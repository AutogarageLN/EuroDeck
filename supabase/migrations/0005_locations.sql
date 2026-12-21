-- ============================================================================
-- 0005 — Ophaal-/afleverlocaties (compounds, veilingen, haventerminals)
--
-- Stap 2 uit de TransConnect-analyse. Twee soorten rijen in één tabel:
--   * owner_id IS NULL  → publieke catalogus van EuroDeck (alleen service role /
--                         SQL-editor schrijft; iedere ingelogde gebruiker leest).
--   * owner_id = user   → eigen, privé opgeslagen locatie van een dealer/vervoerder.
--
-- De catalogus bouwen we zelf op uit openbare bronnen (website van de terminal/
-- veiling, source_url verplicht in de seed). Niet kopiëren uit andere portals.
--
-- opening_hours (JSONB), lokale tijd in `timezone`:
--   { "mon": [["07:30","16:30"]], "tue": [...], ..., "sat": [], "sun": [] }
--   ontbrekende dag = onbekend, lege lijst = gesloten, meerdere blokken = pauze.
--
-- Idempotent: veilig om opnieuw te draaien.
-- ============================================================================

DO $$ BEGIN
  CREATE TYPE public.location_type AS ENUM ('compound', 'auction', 'port_terminal', 'dealer', 'workshop', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  location_type public.location_type NOT NULL DEFAULT 'compound',
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 200),
  operator TEXT CHECK (operator IS NULL OR char_length(operator) <= 200),
  address TEXT NOT NULL CHECK (char_length(address) BETWEEN 2 AND 300),
  postal_code TEXT CHECK (postal_code IS NULL OR char_length(postal_code) <= 20),
  city TEXT NOT NULL CHECK (char_length(city) BETWEEN 1 AND 120),
  country_code CHAR(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  -- NULL = nog niet gegeocodeerd (verschijnt wel in tekstzoekacties, niet op afstand).
  location GEOGRAPHY(POINT, 4326),
  timezone TEXT NOT NULL DEFAULT 'Europe/Amsterdam',
  opening_hours JSONB CHECK (opening_hours IS NULL OR jsonb_typeof(opening_hours) = 'object'),
  -- Minimale aanmeldtermijn (uren) vóór ophalen; NULL = onbekend/geen.
  aviso_hours SMALLINT CHECK (aviso_hours IS NULL OR aviso_hours BETWEEN 0 AND 336),
  -- Zakelijk aviso-/planningsadres van de locatie (geen persoonlijke adressen).
  aviso_email TEXT CHECK (aviso_email IS NULL OR aviso_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Online planning/slotboeking van de locatie (alleen https).
  planning_url TEXT CHECK (planning_url IS NULL OR planning_url ~* '^https://'),
  pickup_code_required BOOLEAN NOT NULL DEFAULT false,
  pickup_code_hint TEXT CHECK (pickup_code_hint IS NULL OR char_length(pickup_code_hint) <= 300),
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 1000),
  -- Herkomst van publieke catalogusgegevens (openbare bron).
  source_url TEXT CHECK (source_url IS NULL OR source_url ~* '^https://'),
  verified_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  -- Stabiele sleutel voor seeds/imports van de publieke catalogus.
  slug TEXT UNIQUE CHECK (slug IS NULL OR slug ~ '^[a-z0-9-]{3,80}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_locations_geo ON public.locations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_locations_owner ON public.locations(owner_id);
CREATE INDEX IF NOT EXISTS idx_locations_country ON public.locations(country_code);

DROP TRIGGER IF EXISTS trg_locations_updated_at ON public.locations;
CREATE TRIGGER trg_locations_updated_at
  BEFORE UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "locations_select_public_or_own" ON public.locations;
CREATE POLICY "locations_select_public_or_own"
  ON public.locations FOR SELECT
  TO authenticated
  USING ((owner_id IS NULL AND is_active) OR owner_id = auth.uid());

-- Gebruikers beheren alleen hun eigen privé-locaties. Catalogus (owner_id NULL)
-- en verified_at/slug zijn voorbehouden aan de service role.
DROP POLICY IF EXISTS "locations_insert_own" ON public.locations;
CREATE POLICY "locations_insert_own"
  ON public.locations FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid() AND verified_at IS NULL AND slug IS NULL);

DROP POLICY IF EXISTS "locations_update_own" ON public.locations;
CREATE POLICY "locations_update_own"
  ON public.locations FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid() AND verified_at IS NULL AND slug IS NULL);

DROP POLICY IF EXISTS "locations_delete_own" ON public.locations;
CREATE POLICY "locations_delete_own"
  ON public.locations FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid());

-- Koppeling rit ↔ locatie (optioneel; adresvelden op de rit blijven leidend
-- voor CMR/machtiging, de locatie levert openingstijden en aviso-regels).
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS pickup_location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dropoff_location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_shipments_pickup_location ON public.shipments(pickup_location_id);

-- ----------------------------------------------------------------------------
-- search_locations: tekst + land + optioneel nabij een punt.
-- SECURITY INVOKER → RLS van `locations` blijft gelden.
-- Volgorde: naam begint met zoekterm, dan bevat, dan afstand, dan naam.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_locations(
  p_query TEXT DEFAULT NULL,
  p_country TEXT DEFAULT NULL,
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lng DOUBLE PRECISION DEFAULT NULL,
  p_radius_m DOUBLE PRECISION DEFAULT NULL,
  p_type public.location_type DEFAULT NULL,
  p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
  id UUID,
  is_own BOOLEAN,
  location_type public.location_type,
  name TEXT,
  operator TEXT,
  address TEXT,
  postal_code TEXT,
  city TEXT,
  country_code CHAR(2),
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  timezone TEXT,
  opening_hours JSONB,
  aviso_hours SMALLINT,
  aviso_email TEXT,
  planning_url TEXT,
  pickup_code_required BOOLEAN,
  pickup_code_hint TEXT,
  notes TEXT,
  source_url TEXT,
  verified_at TIMESTAMPTZ,
  distance_m DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  WITH params AS (
    SELECT
      NULLIF(btrim(p_query), '') AS q,
      CASE WHEN NULLIF(btrim(p_query), '') IS NULL THEN NULL
           ELSE '%' || replace(replace(replace(lower(btrim(p_query)), '\', '\\'), '%', '\%'), '_', '\_') || '%' END AS q_like,
      CASE WHEN NULLIF(btrim(p_query), '') IS NULL THEN NULL
           ELSE replace(replace(replace(lower(btrim(p_query)), '\', '\\'), '%', '\%'), '_', '\_') || '%' END AS q_prefix,
      CASE WHEN p_lat IS NULL OR p_lng IS NULL THEN NULL
           ELSE ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography END AS pt
  )
  SELECT
    l.id,
    (l.owner_id IS NOT NULL) AS is_own,
    l.location_type,
    l.name,
    l.operator,
    l.address,
    l.postal_code,
    l.city,
    l.country_code,
    ST_Y(l.location::geometry) AS lat,
    ST_X(l.location::geometry) AS lng,
    l.timezone,
    l.opening_hours,
    l.aviso_hours,
    l.aviso_email,
    l.planning_url,
    l.pickup_code_required,
    l.pickup_code_hint,
    l.notes,
    l.source_url,
    l.verified_at,
    CASE WHEN p.pt IS NULL OR l.location IS NULL THEN NULL ELSE ST_Distance(l.location, p.pt) END AS distance_m
  FROM public.locations l
  CROSS JOIN params p
  WHERE
    (l.owner_id IS NOT NULL OR l.is_active)
    AND (p_country IS NULL OR l.country_code = upper(p_country))
    AND (p_type IS NULL OR l.location_type = p_type)
    AND (
      p.q_like IS NULL
      OR lower(l.name) LIKE p.q_like
      OR lower(coalesce(l.operator, '')) LIKE p.q_like
      OR lower(l.city) LIKE p.q_like
      OR lower(coalesce(l.postal_code, '')) LIKE p.q_like
    )
    AND (
      p_radius_m IS NULL OR p.pt IS NULL
      OR (l.location IS NOT NULL AND ST_DWithin(l.location, p.pt, p_radius_m))
    )
  ORDER BY
    CASE WHEN p.q_prefix IS NOT NULL AND (lower(l.name) LIKE p.q_prefix OR lower(coalesce(l.operator, '')) LIKE p.q_prefix) THEN 0 ELSE 1 END,
    CASE WHEN p.pt IS NULL OR l.location IS NULL THEN NULL ELSE ST_Distance(l.location, p.pt) END NULLS LAST,
    (l.owner_id IS NULL),
    l.name
  LIMIT LEAST(GREATEST(coalesce(p_limit, 20), 1), 50);
$$;

REVOKE EXECUTE ON FUNCTION public.search_locations(TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, public.location_type, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_locations(TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, public.location_type, INTEGER) TO authenticated, service_role;

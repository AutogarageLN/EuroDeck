-- ============================================================================
-- 0011: bedrijfscontrole bij aanmelden, voor autobedrijven EN transporteurs
--
--   1. company_documents + privé-bucket company-docs: bewijs van inschrijving (bijv.
--      KvK-uittreksel). Geen enkele policy: alleen de server (service role) kan erbij.
--   2. review_company(): goedkeuren/afwijzen in één transactie, alleen service role.
--   3. Zonder goedkeuring (profiles.is_verified) geen gegevens van anderen, geen rit
--      plaatsen en niet op de kaart. Gold tot nu toe alleen voor transporteurs.
--   4. Wie na goedkeuring bedrijfsnaam, land, KvK- of btw-nummer wijzigt, moet opnieuw
--      gecontroleerd worden. Een leeg nummer alsnog invullen mag wel.
--   5. handle_new_user() neemt ook vat_number en country_code over.
--
-- Bestaande autobedrijven (aangemeld vóór 30-12-2026 14:00 UTC) worden één keer goedgekeurd,
-- zodat niemand buitengesloten raakt. Vereist 0010. Veilig om opnieuw te draaien.
-- ============================================================================

-- Alleen bij de eerste keer draaien, anders zou een ingetrokken goedkeuring terugkomen.
DO $$ BEGIN
  IF to_regclass('public.company_documents') IS NULL THEN
    UPDATE public.profiles SET is_verified = true
    WHERE role = 'dealer' AND NOT is_verified AND created_at < '2026-12-30 14:00:00+00';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 1. Bewijsstukken. Het bestand verdwijnt na de beslissing (dagelijkse opruimroute);
--    dan worden storage_path en original_filename NULL en blijven uitkomst en datum over.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path TEXT,
  original_filename TEXT,
  content_type TEXT NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status = 'pending') = (reviewed_at IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_pending_company_document
  ON public.company_documents(user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_company_documents_user ON public.company_documents(user_id, created_at DESC);

ALTER TABLE public.company_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.company_documents FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_documents TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('company-docs', 'company-docs', false, 4194304, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- 2. p_document_id = het document dat de beheerder heeft bekeken. Is het intussen vervangen,
--    dan volgt een fout en verandert er niets. NULL = beslissen zonder document.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_company(
  p_user_id UUID,
  p_verified BOOLEAN,
  p_reviewer UUID,
  p_document_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.company_documents
  SET status = CASE WHEN p_verified THEN 'approved' ELSE 'rejected' END,
      rejection_reason = CASE WHEN p_verified THEN NULL ELSE p_reason END,
      reviewed_by = p_reviewer,
      reviewed_at = now()
  WHERE user_id = p_user_id AND status = 'pending'
    AND (p_document_id IS NULL OR id = p_document_id);
  IF NOT FOUND AND p_document_id IS NOT NULL THEN
    RAISE EXCEPTION 'document_changed';
  END IF;

  UPDATE public.profiles SET is_verified = p_verified WHERE id = p_user_id;
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.review_company(UUID, BOOLEAN, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_company(UUID, BOOLEAN, UUID, UUID, TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 3a. Policies: alleen een goedgekeurd autobedrijf plaatst ritten, alleen een goedgekeurde
--     transporteur zet zich op de kaart, en alleen goedgekeurde accounts zien anderen.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "shipments_insert_dealer" ON public.shipments;
CREATE POLICY "shipments_insert_dealer"
  ON public.shipments FOR INSERT
  TO authenticated
  WITH CHECK (
    dealer_id = auth.uid()
    AND status = 'open'
    AND transporter_id IS NULL
    AND public.current_user_role() = 'dealer'
    AND public.current_user_is_verified()
  );

DROP POLICY IF EXISTS "driver_avail_insert_own" ON public.driver_availability;
CREATE POLICY "driver_avail_insert_own"
  ON public.driver_availability FOR INSERT
  TO authenticated
  WITH CHECK (
    is_demo = false
    AND driver_id = auth.uid()
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
  );

DROP POLICY IF EXISTS "driver_avail_select_active_or_own" ON public.driver_availability;
CREATE POLICY "driver_avail_select_active_or_own"
  ON public.driver_availability FOR SELECT
  TO authenticated
  USING (
    driver_id = auth.uid()
    OR (is_active = true AND expires_at > now() AND public.current_user_is_verified())
  );

-- ----------------------------------------------------------------------------
-- 3b. Zelfde functies als voorheen, met controle op beide kanten: de kijker moet zijn
--     goedgekeurd en het getoonde bedrijf ook. Grants blijven bij CREATE OR REPLACE staan.
-- ----------------------------------------------------------------------------
-- Was 0001.
CREATE OR REPLACE FUNCTION public.get_live_drivers(
  min_lat DOUBLE PRECISION DEFAULT 34.0,
  min_lng DOUBLE PRECISION DEFAULT -12.0,
  max_lat DOUBLE PRECISION DEFAULT 71.0,
  max_lng DOUBLE PRECISION DEFAULT 40.0,
  min_spots SMALLINT DEFAULT 1,
  min_weight_kg INTEGER DEFAULT 0,
  require_winch BOOLEAN DEFAULT false
)
RETURNS TABLE (
  id UUID,
  driver_id UUID,
  is_demo BOOLEAN,
  company_name TEXT,
  driver_name TEXT,
  current_label TEXT,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  destination_label TEXT,
  destination_lat DOUBLE PRECISION,
  destination_lng DOUBLE PRECISION,
  free_spots SMALLINT,
  max_weight_kg INTEGER,
  trailer_type public.trailer_type,
  has_winch BOOLEAN,
  truck_plate TEXT,
  note TEXT,
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    da.id,
    da.driver_id,
    da.is_demo,
    CASE WHEN da.is_demo THEN COALESCE(da.demo_company_name, 'Demo Transport') ELSE COALESCE(p.company_name, '') END AS company_name,
    CASE WHEN da.is_demo THEN COALESCE(da.demo_driver_name, 'Demo Chauffeur') ELSE COALESCE(p.contact_name, '') END AS driver_name,
    da.current_label,
    ST_Y(da.current_location::geometry) AS current_lat,
    ST_X(da.current_location::geometry) AS current_lng,
    da.destination_label,
    CASE WHEN da.destination_location IS NOT NULL THEN ST_Y(da.destination_location::geometry) END AS destination_lat,
    CASE WHEN da.destination_location IS NOT NULL THEN ST_X(da.destination_location::geometry) END AS destination_lng,
    da.free_spots,
    da.max_weight_kg,
    da.trailer_type,
    da.has_winch,
    da.truck_plate,
    da.note,
    da.expires_at,
    da.updated_at
  FROM public.driver_availability da
  LEFT JOIN public.profiles p ON p.id = da.driver_id
  WHERE
    (public.current_user_is_verified() OR da.driver_id = auth.uid())
    AND (da.is_demo OR p.is_verified OR da.driver_id = auth.uid())
    AND da.is_active = true
    AND da.expires_at > now()
    AND da.free_spots >= min_spots
    AND da.max_weight_kg >= min_weight_kg
    AND (NOT require_winch OR da.has_winch = true)
    AND ST_Covers(
      ST_MakeEnvelope(min_lng, min_lat, max_lng, max_lat, 4326)::geography,
      da.current_location
    )
  ORDER BY da.updated_at DESC
  LIMIT 250;
$$;

-- Was 0008.
CREATE OR REPLACE FUNCTION public.get_open_shipments(
  p_shipment_id UUID DEFAULT NULL,
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  id UUID,
  reference_code TEXT,
  status public.shipment_status,
  vehicle_country CHAR(2),
  make TEXT,
  model TEXT,
  color TEXT,
  weight_kg INTEGER,
  length_mm INTEGER,
  width_mm INTEGER,
  height_mm INTEGER,
  is_running BOOLEAN,
  requires_winch BOOLEAN,
  pickup_city TEXT,
  pickup_country CHAR(2),
  pickup_window_start TIMESTAMPTZ,
  pickup_window_end TIMESTAMPTZ,
  dropoff_city TEXT,
  dropoff_country CHAR(2),
  dropoff_window_end TIMESTAMPTZ,
  pricing_mode public.pricing_mode,
  target_price_eur NUMERIC,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id, s.reference_code, s.status, s.vehicle_country, s.make, s.model, s.color,
    s.weight_kg, s.length_mm, s.width_mm, s.height_mm, s.is_running, s.requires_winch,
    s.pickup_city, s.pickup_country, s.pickup_window_start, s.pickup_window_end,
    s.dropoff_city, s.dropoff_country, s.dropoff_window_end,
    s.pricing_mode, s.target_price_eur, s.created_at
  FROM public.shipments s
  JOIN public.profiles p ON p.id = s.dealer_id AND p.is_verified
  WHERE s.status = 'open'
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
    AND (p_shipment_id IS NULL OR s.id = p_shipment_id)
  ORDER BY s.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;

-- Was 0008.
CREATE OR REPLACE FUNCTION public.find_shipments_along_route(
  route_geojson TEXT,
  radius_meters DOUBLE PRECISION DEFAULT 30000
)
RETURNS TABLE (
  id UUID,
  reference_code TEXT,
  make TEXT,
  model TEXT,
  weight_kg INTEGER,
  is_running BOOLEAN,
  requires_winch BOOLEAN,
  pickup_city TEXT,
  pickup_country CHAR(2),
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  dropoff_city TEXT,
  dropoff_country CHAR(2),
  pricing_mode public.pricing_mode,
  target_price_eur NUMERIC,
  distance_m DOUBLE PRECISION
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
#variable_conflict use_column
DECLARE
  v_route_geog GEOGRAPHY;
  v_radius DOUBLE PRECISION;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF public.current_user_role() IS DISTINCT FROM 'transporter' OR NOT public.current_user_is_verified() THEN
    RETURN;
  END IF;

  v_route_geog := ST_SetSRID(ST_GeomFromGeoJSON(route_geojson), 4326)::geography;
  -- Straal in stappen van 5 km (minimaal 5), anders is het adres met een kleine straal te peilen.
  v_radius := GREATEST(ceil(COALESCE(radius_meters, 30000) / 5000), 1) * 5000;

  RETURN QUERY
  SELECT
    s.id,
    s.reference_code,
    s.make,
    s.model,
    s.weight_kg,
    s.is_running,
    s.requires_winch,
    s.pickup_city,
    s.pickup_country,
    round(ST_Y(s.pickup_location::geometry)::numeric, 1)::double precision,
    round(ST_X(s.pickup_location::geometry)::numeric, 1)::double precision,
    s.dropoff_city,
    s.dropoff_country,
    s.pricing_mode,
    s.target_price_eur,
    round(ST_Distance(s.pickup_location, v_route_geog) / 5000) * 5000 AS distance_m
  FROM public.shipments s
  JOIN public.profiles p ON p.id = s.dealer_id AND p.is_verified
  WHERE
    s.status = 'open'
    AND ST_DWithin(s.pickup_location, v_route_geog, v_radius)
  ORDER BY round(ST_Distance(s.pickup_location, v_route_geog) / 5000), s.created_at DESC
  LIMIT 100;
END;
$$;

-- Was 0010.
CREATE OR REPLACE FUNCTION public.get_open_dealers()
RETURNS TABLE (
  pin_id UUID,
  company_name TEXT,
  pickup_city TEXT,
  pickup_country CHAR(2),
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  open_count INTEGER,
  shipment_ids UUID[],
  latest_created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT
    (array_agg(s.id ORDER BY s.created_at DESC, s.id))[1],
    NULLIF(btrim(min(p.company_name)), ''),
    (array_agg(btrim(s.pickup_city) ORDER BY s.created_at DESC, s.id))[1],
    s.pickup_country,
    round(avg(ST_Y(s.pickup_location::geometry))::numeric, 1)::double precision,
    round(avg(ST_X(s.pickup_location::geometry))::numeric, 1)::double precision,
    count(*)::integer,
    array_agg(s.id ORDER BY s.created_at DESC, s.id),
    max(s.created_at)
  FROM public.shipments s
  JOIN public.profiles p ON p.id = s.dealer_id AND p.is_verified
  WHERE s.status = 'open'
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
  GROUP BY s.dealer_id, lower(btrim(s.pickup_city)), s.pickup_country
  ORDER BY max(s.created_at) DESC
  LIMIT 500;
$$;

-- ----------------------------------------------------------------------------
-- 4. Zonder dit kan een goedgekeurd account zich daarna voordoen als een ander bedrijf.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    IF NEW.id <> OLD.id OR NEW.role <> OLD.role OR NEW.is_verified <> OLD.is_verified THEN
      RAISE EXCEPTION 'Cannot modify immutable profile fields (id, role, is_verified)';
    END IF;
    IF btrim(NEW.company_name) <> btrim(OLD.company_name)
       OR NEW.country_code <> OLD.country_code
       OR (COALESCE(btrim(OLD.kvk_number), '') <> '' AND btrim(OLD.kvk_number) <> COALESCE(btrim(NEW.kvk_number), ''))
       OR (COALESCE(btrim(OLD.vat_number), '') <> '' AND btrim(OLD.vat_number) <> COALESCE(btrim(NEW.vat_number), '')) THEN
      NEW.is_verified := false;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Was 0007. is_verified wordt bewust nooit uit metadata gelezen.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role := 'dealer';
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'role', '') IN ('dealer', 'transporter') THEN
    v_role := (NEW.raw_user_meta_data->>'role')::public.user_role;
  END IF;

  INSERT INTO public.profiles (id, role, company_name, contact_name, email, kvk_number, city, vat_number, country_code)
  VALUES (
    NEW.id,
    v_role,
    COALESCE(NEW.raw_user_meta_data->>'company_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'contact_name', ''),
    NEW.email,
    NULLIF(btrim(NEW.raw_user_meta_data->>'kvk_number'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'city'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'vat_number'), ''),
    -- Nooit de aanmelding laten mislukken op een ongeldige landcode.
    CASE WHEN upper(btrim(NEW.raw_user_meta_data->>'country_code')) ~ '^[A-Z]{2}$'
      THEN upper(btrim(NEW.raw_user_meta_data->>'country_code')) ELSE 'NL' END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

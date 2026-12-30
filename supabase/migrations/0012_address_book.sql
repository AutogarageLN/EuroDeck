-- ============================================================================
-- 0012 — Adresboek: importeren, onthouden en beter zoeken
--
-- Het adresboek is de bestaande tabel `locations` met owner_id = gebruiker (0005).
-- Alle functies hieronder zijn SECURITY INVOKER: RLS blijft gelden, dus niemand
-- ziet of wijzigt adressen van een ander account.
--
-- Vereist 0005. Idempotent: veilig om opnieuw te draaien.
-- ============================================================================

ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ;

-- Een vertrekpunt kan alleen een plaats zijn ("Venlo"): straat mag leeg zijn ('').
ALTER TABLE public.locations DROP CONSTRAINT IF EXISTS locations_address_check;
ALTER TABLE public.locations ADD CONSTRAINT locations_address_check CHECK (char_length(address) <= 300);

-- ----------------------------------------------------------------------------
-- import_locations: voegt adressen toe, slaat bestaande (zelfde naam + adres) over.
-- p_items: [{ name, address, postal_code, city, country_code, notes, lat, lng }]
-- Validatie van de velden gebeurt in de API (Zod) en door de CHECK's op de tabel.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.import_locations(p_items JSONB)
RETURNS TABLE (inserted INTEGER, skipped INTEGER)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_total INTEGER;
  v_inserted INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) > 1000 THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;
  v_total := jsonb_array_length(p_items);

  -- Twee gelijktijdige imports van hetzelfde account mogen geen dubbele adressen geven.
  PERFORM pg_advisory_xact_lock(hashtextextended('locations:' || v_uid::text, 0));

  WITH src AS (
    SELECT DISTINCT ON (lower(btrim(i.name)), lower(btrim(i.address)), lower(btrim(i.city)), i.country_code)
      i.*
    FROM (
      SELECT x.*, e.ord
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS e(item, ord)
      CROSS JOIN LATERAL jsonb_to_record(e.item) AS x(
        name TEXT, address TEXT, postal_code TEXT, city TEXT, country_code TEXT,
        notes TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION
      )
    ) i
    ORDER BY lower(btrim(i.name)), lower(btrim(i.address)), lower(btrim(i.city)), i.country_code, i.ord
  )
  INSERT INTO public.locations (owner_id, location_type, name, address, postal_code, city, country_code, notes, location)
  SELECT
    v_uid, 'other', btrim(s.name), COALESCE(btrim(s.address), ''), NULLIF(btrim(s.postal_code), ''),
    btrim(s.city), s.country_code, NULLIF(btrim(s.notes), ''),
    CASE WHEN s.lat IS NULL OR s.lng IS NULL THEN NULL
         ELSE ST_SetSRID(ST_MakePoint(s.lng, s.lat), 4326)::geography END
  FROM src s
  WHERE NOT EXISTS (
    SELECT 1 FROM public.locations l
    WHERE l.owner_id = v_uid
      AND lower(btrim(l.name)) = lower(btrim(s.name))
      AND lower(btrim(l.address)) = lower(COALESCE(btrim(s.address), ''))
      AND lower(btrim(l.city)) = lower(btrim(s.city))
      AND l.country_code = s.country_code
  );
  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  IF (SELECT count(*) FROM public.locations l WHERE l.owner_id = v_uid) > 5000 THEN
    RAISE EXCEPTION 'address_book_full';
  END IF;

  RETURN QUERY SELECT v_inserted, v_total - v_inserted;
END;
$$;

-- ----------------------------------------------------------------------------
-- remember_location: bewaart een gebruikt adres, of zet het bestaande bovenaan.
-- Zelfde straat + plaats + land telt als hetzelfde adres, ook onder een andere naam.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remember_location(
  p_name TEXT,
  p_address TEXT,
  p_postal_code TEXT,
  p_city TEXT,
  p_country TEXT
)
RETURNS TABLE (location_id UUID, created BOOLEAN)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_address TEXT := COALESCE(btrim(p_address), '');
  v_city TEXT := btrim(p_city);
  v_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('locations:' || v_uid::text, 0));

  SELECT l.id INTO v_id
  FROM public.locations l
  WHERE l.owner_id = v_uid
    AND lower(btrim(l.address)) = lower(v_address)
    AND lower(btrim(l.city)) = lower(v_city)
    AND l.country_code = p_country
  ORDER BY (lower(btrim(l.name)) = lower(COALESCE(btrim(p_name), ''))) DESC, l.last_used_at DESC NULLS LAST, l.created_at
  LIMIT 1;

  IF v_id IS NOT NULL THEN
    UPDATE public.locations SET last_used_at = now() WHERE id = v_id;
    RETURN QUERY SELECT v_id, false;
    RETURN;
  END IF;

  IF (SELECT count(*) FROM public.locations l WHERE l.owner_id = v_uid) >= 5000 THEN
    RAISE EXCEPTION 'address_book_full';
  END IF;

  INSERT INTO public.locations (owner_id, location_type, name, address, postal_code, city, country_code, last_used_at)
  VALUES (
    v_uid, 'other',
    COALESCE(NULLIF(btrim(p_name), ''), left(concat_ws(', ', NULLIF(v_address, ''), v_city), 200)),
    v_address, NULLIF(btrim(p_postal_code), ''), v_city, p_country, now()
  )
  RETURNING id INTO v_id;
  RETURN QUERY SELECT v_id, true;
END;
$$;

-- ----------------------------------------------------------------------------
-- search_locations (was 0005): zelfde signatuur en kolommen. Nieuw:
--   * zoekt ook op straat, en elk woord telt los ("bca barneveld");
--   * eigen adressen staan boven de catalogus, laatst gebruikte eerst.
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
      NULLIF(replace(replace(replace(lower(btrim(p_query)), '\', '\\'), '%', '\%'), '_', '\_'), '') AS q,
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
      p.q IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM regexp_split_to_table(p.q, '\s+') AS w(word)
        WHERE lower(concat_ws(' ', l.name, l.operator, l.address, l.postal_code, l.city)) NOT LIKE '%' || w.word || '%'
      )
    )
    AND (
      p_radius_m IS NULL OR p.pt IS NULL
      OR (l.location IS NOT NULL AND ST_DWithin(l.location, p.pt, p_radius_m))
    )
  ORDER BY
    CASE WHEN p.pt IS NULL OR l.location IS NULL THEN NULL ELSE ST_Distance(l.location, p.pt) END NULLS LAST,
    (l.owner_id IS NULL),
    CASE WHEN p.q IS NOT NULL AND (lower(l.name) LIKE p.q || '%' OR lower(coalesce(l.operator, '')) LIKE p.q || '%') THEN 0 ELSE 1 END,
    l.last_used_at DESC NULLS LAST,
    l.name
  LIMIT LEAST(GREATEST(coalesce(p_limit, 20), 1), 50);
$$;

REVOKE EXECUTE ON FUNCTION public.import_locations(JSONB) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.remember_location(TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.search_locations(TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, public.location_type, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_locations(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remember_location(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_locations(TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, public.location_type, INTEGER) TO authenticated, service_role;

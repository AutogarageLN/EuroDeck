-- ============================================================================
-- 0013 — Vertrek- en aankomstdatum bij de beschikbaarheid van een transporteur
--
-- Beide datums zijn los in te vullen. Ze staan op de kaart voor iedereen die de
-- transporteur daar al mag zien (0011). Hoe lang de pin zichtbaar blijft, bepaalt
-- nog steeds `expires_at`; de app verlengt die tot en met de vertrekdatum
-- (zie availabilityExpiresAt in src/lib/validation/availability.ts).
--
-- Vereist 0011. Idempotent: veilig om opnieuw te draaien.
-- ============================================================================

ALTER TABLE public.driver_availability
  ADD COLUMN IF NOT EXISTS departure_date DATE,
  ADD COLUMN IF NOT EXISTS arrival_date DATE;

ALTER TABLE public.driver_availability DROP CONSTRAINT IF EXISTS chk_driver_avail_dates;
ALTER TABLE public.driver_availability ADD CONSTRAINT chk_driver_avail_dates
  CHECK (departure_date IS NULL OR arrival_date IS NULL OR arrival_date >= departure_date);

-- Was 0011. Alleen de twee datumkolommen zijn nieuw; extra kolommen vereisen DROP + CREATE.
DROP FUNCTION IF EXISTS public.get_live_drivers(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, SMALLINT, INTEGER, BOOLEAN);
CREATE FUNCTION public.get_live_drivers(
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
  updated_at TIMESTAMPTZ,
  departure_date DATE,
  arrival_date DATE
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
    da.updated_at,
    da.departure_date,
    da.arrival_date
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

REVOKE EXECUTE ON FUNCTION public.get_live_drivers(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, SMALLINT, INTEGER, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_live_drivers(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, SMALLINT, INTEGER, BOOLEAN) TO authenticated, service_role;

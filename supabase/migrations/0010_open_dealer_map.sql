-- ============================================================================
-- 0010: autobedrijven met open ritten op de kaart van de transporteur
--
-- get_open_dealers(): één pin per autobedrijf per ophaalplaats, met bedrijfsnaam
-- (besluit Léon, 30-12). Alleen GEVERIFIEERDE transporteurs krijgen rijen. Een autobedrijf
-- krijgt altijd 0 rijen: het mag niet zien waar andere bedrijven auto's hebben staan.
-- Verifieer dus nooit een autobedrijf dat zich als transporteur aanmeldt.
--
-- De pin staat op de ophaalplaats, afgerond op 0,1 graad (zoals
-- find_shipments_along_route in 0008), nooit op het adres.
-- Vereist 0008 en 0009. Idempotent, wijzigt of verwijdert geen rijen.
-- ============================================================================

-- pin_id is het ID van de nieuwste open rit. Geen dealer_id, contact of adres: die volgen na de match.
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
  JOIN public.profiles p ON p.id = s.dealer_id
  WHERE s.status = 'open'
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
  GROUP BY s.dealer_id, lower(btrim(s.pickup_city)), s.pickup_country
  ORDER BY max(s.created_at) DESC
  LIMIT 500;
$$;

REVOKE EXECUTE ON FUNCTION public.get_open_dealers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_open_dealers() TO authenticated, service_role;

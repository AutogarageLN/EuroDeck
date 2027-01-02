-- ============================================================================
-- 0015: gegevens verwijderen volgens de bewaartermijnen in de privacyverklaring (artikel 9)
--
--   Beschikbaarheid op de kaart   28 dagen na verlopen (belofte: uiterlijk 30 dagen)
--   Rit met een match             3 jaar na aflevering of annulering
--   Rit zonder match              1 jaar na de laatste wijziging
--
-- LET OP: zodra deze migratie is gedraaid en /api/cron/retention op main staat, verwijdert die
-- route elke nacht definitief. Zonder deze migratie doet de route niets. Uitzetten: haal de
-- regel uit vercel.json of trek EXECUTE op delete_expired_shipments en
-- purge_expired_availability in.
--
-- Bij een geschil: INSERT INTO retention_holds (shipment_id, reason) VALUES ('<id>', '<reden>');
-- De rit blijft dan staan tot die regel weg is.
--
-- Alles hier is alleen voor de service role. Veilig om opnieuw te draaien.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.retention_holds (
  shipment_id UUID PRIMARY KEY REFERENCES public.shipments(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.retention_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.retention_holds FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.retention_holds TO service_role;

-- Enige plek waar staat wanneer een rit weg mag. Ritten die nog lopen (matched, loaded) nooit.
CREATE OR REPLACE FUNCTION public.expired_shipment_ids(p_limit INTEGER DEFAULT 50)
RETURNS TABLE (shipment_id UUID)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT s.id
  FROM public.shipments s
  WHERE (
      (s.status = 'delivered' AND s.delivered_at < now() - interval '3 years')
      OR (s.status = 'cancelled' AND (s.matched_at IS NOT NULL OR s.transporter_id IS NOT NULL)
          AND s.cancelled_at < now() - interval '3 years')
      OR (s.status IN ('open', 'cancelled') AND s.matched_at IS NULL AND s.transporter_id IS NULL
          AND s.updated_at < now() - interval '1 year')
    )
    AND NOT EXISTS (SELECT 1 FROM public.retention_holds h WHERE h.shipment_id = s.id)
  ORDER BY s.updated_at, s.id
  LIMIT p_limit;
$$;

-- Alle bestanden in de map van een verlopen rit, ook vervangen foto's zonder rij in de database.
CREATE OR REPLACE FUNCTION public.expired_shipment_files(p_ids UUID[])
RETURNS TABLE (bucket_id TEXT, name TEXT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT o.bucket_id, o.name
  FROM storage.objects o
  WHERE o.bucket_id IN ('shipment-photos', 'signatures', 'transport-docs')
    AND split_part(o.name, '/', 1) IN (
      SELECT e.shipment_id::text FROM public.expired_shipment_ids(NULL) e WHERE e.shipment_id = ANY (p_ids)
    );
$$;

-- Verwijdert de rit met biedingen, foto's, documenten, aanmeldingen en meldingen (cascade).
-- Controleert alles opnieuw, en slaat een rit over zolang er nog bestanden in de opslag staan.
CREATE OR REPLACE FUNCTION public.delete_expired_shipments(p_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.shipments s
  WHERE s.id = ANY (p_ids)
    AND s.id IN (SELECT e.shipment_id FROM public.expired_shipment_ids(NULL) e)
    AND NOT EXISTS (SELECT 1 FROM public.expired_shipment_files(ARRAY[s.id]));
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_expired_availability()
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.driver_availability
  WHERE NOT is_demo AND expires_at < now() - interval '28 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.expired_shipment_ids(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.expired_shipment_files(UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_expired_shipments(UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_expired_availability() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expired_shipment_ids(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.expired_shipment_files(UUID[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_expired_shipments(UUID[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_expired_availability() TO service_role;

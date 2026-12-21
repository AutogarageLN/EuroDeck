-- ============================================================================
-- 0006 — Aviso (vooraanmelding bij het ophaalpunt) + QR-verificatie van de
--        afhaalmachtiging
--
-- Stap 3 uit de TransConnect-analyse.
--   * transport_documents krijgt een geheim verificatietoken (64 hex, 256 bit)
--     dat als QR-code op de afhaalmachtiging staat, plus intrekking en teller.
--   * verify_authorization(token) is publiek (anon) aanroepbaar zodat de poort
--     van een compound zonder account kan checken of de machtiging geldig is.
--     Het geeft alleen terug wat al op de machtiging zelf staat; nooit e-mail,
--     telefoon, KvK, BTW of handtekeningen.
--   * shipment_avisos logt elke verstuurde aviso (audit trail).
--
-- Idempotent: veilig om opnieuw te draaien.
-- ============================================================================

ALTER TABLE public.transport_documents
  ADD COLUMN IF NOT EXISTS verification_token TEXT
    DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verified_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ;

-- Bestaande rijen krijgen via de DEFAULT al een token; voor de zekerheid:
UPDATE public.transport_documents
SET verification_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
WHERE verification_token IS NULL;

ALTER TABLE public.transport_documents ALTER COLUMN verification_token SET NOT NULL;

DO $$ BEGIN
  ALTER TABLE public.transport_documents
    ADD CONSTRAINT transport_documents_verification_token_format CHECK (verification_token ~ '^[a-f0-9]{64}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_docs_verification_token ON public.transport_documents(verification_token);

-- ----------------------------------------------------------------------------
-- Publieke verificatie. SECURITY DEFINER omdat anon geen RLS-toegang heeft;
-- de functie geeft bewust een beperkte, vaste set velden terug.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_authorization(p_token TEXT)
RETURNS TABLE (
  status TEXT,
  doc_number TEXT,
  reference_code TEXT,
  issued_at TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  principal_company TEXT,
  carrier_company TEXT,
  driver_full_name TEXT,
  truck_plate TEXT,
  vehicle_make TEXT,
  vehicle_model TEXT,
  vehicle_plate TEXT,
  vehicle_vin_last6 TEXT,
  pickup_company TEXT,
  pickup_city TEXT,
  pickup_country TEXT,
  verified_count INTEGER
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_doc public.transport_documents;
  v_ship public.shipments;
  v_valid_until TIMESTAMPTZ;
  v_status TEXT;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ,
      NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT * INTO v_doc
  FROM public.transport_documents d
  WHERE d.verification_token = p_token AND d.doc_type = 'authorization';

  IF v_doc.id IS NULL THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ,
      NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::INTEGER;
    RETURN;
  END IF;

  SELECT * INTO v_ship FROM public.shipments s WHERE s.id = v_doc.shipment_id;

  BEGIN
    v_valid_until := (v_doc.payload_json ->> 'valid_until')::TIMESTAMPTZ;
  EXCEPTION WHEN others THEN
    v_valid_until := NULL;
  END;

  v_status := CASE
    WHEN v_doc.revoked_at IS NOT NULL THEN 'revoked'
    WHEN v_ship.status = 'cancelled' THEN 'cancelled'
    WHEN v_ship.status IN ('loaded', 'delivered') THEN 'already_collected'
    WHEN v_valid_until IS NOT NULL AND v_valid_until < now() THEN 'expired'
    WHEN v_ship.status = 'matched' THEN 'valid'
    ELSE 'invalid'
  END;

  UPDATE public.transport_documents
  SET verified_count = verified_count + 1, last_verified_at = now()
  WHERE id = v_doc.id;

  RETURN QUERY SELECT
    v_status,
    v_doc.doc_number,
    v_ship.reference_code,
    v_doc.created_at,
    v_valid_until,
    v_doc.revoked_at,
    v_doc.payload_json #>> '{principal,company_name}',
    v_doc.payload_json #>> '{carrier,company_name}',
    v_doc.auth_driver_full_name,
    v_doc.auth_truck_plate,
    v_ship.make,
    v_ship.model,
    v_ship.license_plate,
    CASE WHEN v_ship.vin IS NULL THEN NULL ELSE right(v_ship.vin, 6) END,
    v_ship.pickup_company,
    v_ship.pickup_city,
    v_ship.pickup_country::TEXT,
    v_doc.verified_count + 1;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_authorization(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_authorization(TEXT) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Aviso-log
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shipment_avisos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  authorization_document_id UUID REFERENCES public.transport_documents(id) ON DELETE SET NULL,
  sent_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  language public.doc_lang NOT NULL DEFAULT 'nl',
  recipients TEXT[] NOT NULL CHECK (cardinality(recipients) BETWEEN 1 AND 5),
  planned_pickup_at TIMESTAMPTZ NOT NULL,
  truck_plate TEXT,
  driver_full_name TEXT,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  provider_message_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_avisos_shipment ON public.shipment_avisos(shipment_id, created_at DESC);

ALTER TABLE public.shipment_avisos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "avisos_select_participants" ON public.shipment_avisos;
CREATE POLICY "avisos_select_participants"
  ON public.shipment_avisos FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.shipments s
    WHERE s.id = shipment_id AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
  ));

-- Alleen insert (geen update/delete): het log is append-only.
DROP POLICY IF EXISTS "avisos_insert_participants" ON public.shipment_avisos;
CREATE POLICY "avisos_insert_participants"
  ON public.shipment_avisos FOR INSERT
  TO authenticated
  WITH CHECK (
    sent_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
    )
  );

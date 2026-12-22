-- ============================================================================
-- 0007 — Fase 5
--   1. handle_new_user() neemt ook kvk_number en city uit de signup-metadata over
--      (ging verloren wanneer "Confirm email" aan staat en er nog geen sessie is).
--   2. shipment_notifications: voorkomt dubbele notificatiemails per rit-event.
--   3. verify_authorization() geeft ook auth_id_note terug (staat al op de PDF).
--
-- Idempotent: veilig om opnieuw te draaien.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Profiel bij signup. is_verified wordt bewust NOOIT uit metadata gelezen:
--    raw_user_meta_data is door de gebruiker zelf in te vullen.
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

  INSERT INTO public.profiles (id, role, company_name, contact_name, email, kvk_number, city)
  VALUES (
    NEW.id,
    v_role,
    COALESCE(NEW.raw_user_meta_data->>'company_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'contact_name', ''),
    NEW.email,
    NULLIF(btrim(NEW.raw_user_meta_data->>'kvk_number'), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'city'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Eén rij per verstuurde notificatie, bijv. 'offer_created:<offer_id>'.
--    Alleen de service role leest/schrijft: RLS aan, zonder policies.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shipment_notifications (
  event_key TEXT PRIMARY KEY,
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_shipment ON public.shipment_notifications(shipment_id);

ALTER TABLE public.shipment_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shipment_notifications FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.shipment_notifications TO service_role;

-- ----------------------------------------------------------------------------
-- 3. verify_authorization + auth_id_note. Het returntype wijzigt, dus DROP is
--    nodig (CREATE OR REPLACE kan dat niet). Verder identiek aan 0006.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.verify_authorization(TEXT);

CREATE FUNCTION public.verify_authorization(p_token TEXT)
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
  verified_count INTEGER,
  auth_id_note TEXT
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
      NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::INTEGER, NULL::TEXT;
    RETURN;
  END IF;

  SELECT * INTO v_doc
  FROM public.transport_documents d
  WHERE d.verification_token = p_token AND d.doc_type = 'authorization';

  IF v_doc.id IS NULL THEN
    RETURN QUERY SELECT 'not_found'::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ,
      NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::INTEGER, NULL::TEXT;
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
    v_doc.verified_count + 1,
    v_doc.auth_id_note;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_authorization(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_authorization(TEXT) TO anon, authenticated, service_role;

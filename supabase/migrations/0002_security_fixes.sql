-- ============================================================================
-- EuroDeck MVP — Supabase Migration 0002_security_fixes.sql
-- Beveiligingsfixes op 0001_init.sql (review 2026-12-19, punten 1 t/m 4)
--   1. RPC's niet aanroepbaar zonder inlog + NULL-veilige eigenaarschapschecks
--   2. Geen directe client-inserts meer in transport_documents (alleen via API/service role)
--   3. Dealer mag bij een open rit geen transporteur/prijs/tijdstempels zelf invullen
--   4. Alleen geverifieerde transporteurs mogen vaste-prijs ritten accepteren of bieden
--   0. (gevonden bij testen) Oneindige recursie tussen de RLS-policies van
--      profiles en shipments opgelost met SECURITY DEFINER helpers
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. RLS-recursie: de policy op profiles leest shipments, en de policies op
--    shipments / shipment_offers / driver_availability lezen profiles.
--    Postgres breekt dat af met "infinite recursion detected in policy", waardoor
--    ingelogde gebruikers geen ritten konden lezen/wijzigen en geen bod konden doen.
--    Oplossing: rol en verificatie van de huidige gebruiker opvragen via
--    SECURITY DEFINER functies (die RLS op profiles niet opnieuw triggeren).
--    Het gedrag van de policies blijft verder gelijk aan 0001.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_verified()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT is_verified FROM public.profiles WHERE id = auth.uid()), false);
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_user_is_verified() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_is_verified() TO authenticated, service_role;

DROP POLICY IF EXISTS "driver_avail_insert_own" ON public.driver_availability;
CREATE POLICY "driver_avail_insert_own"
  ON public.driver_availability FOR INSERT
  TO authenticated
  WITH CHECK (
    is_demo = false
    AND driver_id = auth.uid()
    AND public.current_user_role() = 'transporter'
  );

DROP POLICY IF EXISTS "shipments_select_visible" ON public.shipments;
CREATE POLICY "shipments_select_visible"
  ON public.shipments FOR SELECT
  TO authenticated
  USING (
    dealer_id = auth.uid()
    OR transporter_id = auth.uid()
    OR (status = 'open' AND public.current_user_role() = 'transporter')
  );

DROP POLICY IF EXISTS "shipments_insert_dealer" ON public.shipments;
CREATE POLICY "shipments_insert_dealer"
  ON public.shipments FOR INSERT
  TO authenticated
  WITH CHECK (
    dealer_id = auth.uid()
    AND status = 'open'
    AND transporter_id IS NULL
    AND public.current_user_role() = 'dealer'
  );

-- ----------------------------------------------------------------------------
-- 1a. RPC's alleen voor ingelogde gebruikers (Postgres geeft standaard EXECUTE aan PUBLIC)
-- ----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.get_live_drivers(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, SMALLINT, INTEGER, BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.find_shipments_along_route(TEXT, DOUBLE PRECISION) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_fixed_shipment(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_offer(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.transition_shipment_status(UUID, public.shipment_status) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_live_drivers(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, SMALLINT, INTEGER, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.find_shipments_along_route(TEXT, DOUBLE PRECISION) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.accept_fixed_shipment(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.accept_offer(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.transition_shipment_status(UUID, public.shipment_status) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 1b. transition_shipment_status: expliciete inlogcheck + IS DISTINCT FROM
--     (auth.uid() <> x is NULL wanneer auth.uid() NULL is, waardoor de check werd overgeslagen)
--     Verder identiek aan 0001.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transition_shipment_status(
  p_shipment_id UUID,
  p_new_status public.shipment_status
)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_shipment public.shipments;
  v_photo_count INTEGER;
  v_cmr public.transport_documents;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'Shipment not found';
  END IF;

  IF p_new_status = 'cancelled' THEN
    IF auth.uid() IS DISTINCT FROM v_shipment.dealer_id THEN
      RAISE EXCEPTION 'Only the dealer can cancel this shipment';
    END IF;
    IF v_shipment.status NOT IN ('open', 'matched') THEN
      RAISE EXCEPTION 'Cannot cancel after vehicle has been loaded';
    END IF;

    UPDATE public.shipments
    SET status = 'cancelled', cancelled_at = now()
    WHERE id = p_shipment_id
    RETURNING * INTO v_shipment;
    RETURN v_shipment;
  END IF;

  IF p_new_status = 'loaded' THEN
    IF auth.uid() IS DISTINCT FROM v_shipment.transporter_id THEN
      RAISE EXCEPTION 'Only the assigned transporter can mark shipment as loaded';
    END IF;
    IF v_shipment.status <> 'matched' THEN
      RAISE EXCEPTION 'Shipment must be in matched status before loading';
    END IF;

    SELECT COUNT(DISTINCT slot) INTO v_photo_count
    FROM public.shipment_photos
    WHERE shipment_id = p_shipment_id AND phase = 'pickup' AND slot <> 'extra_damage';
    IF v_photo_count < 6 THEN
      RAISE EXCEPTION 'All 6 required pickup photos must be uploaded before marking loaded (found %)', v_photo_count;
    END IF;

    SELECT * INTO v_cmr FROM public.transport_documents
    WHERE shipment_id = p_shipment_id AND doc_type = 'cmr'
    ORDER BY created_at DESC LIMIT 1;
    IF v_cmr.id IS NULL OR v_cmr.pickup_sender_signature_path IS NULL OR v_cmr.pickup_carrier_signature_path IS NULL THEN
      RAISE EXCEPTION 'Pickup CMR signatures (sender and carrier) are required before marking loaded';
    END IF;

    UPDATE public.shipments
    SET status = 'loaded', loaded_at = now()
    WHERE id = p_shipment_id
    RETURNING * INTO v_shipment;
    RETURN v_shipment;
  END IF;

  IF p_new_status = 'delivered' THEN
    IF auth.uid() IS DISTINCT FROM v_shipment.transporter_id THEN
      RAISE EXCEPTION 'Only the assigned transporter can mark shipment as delivered';
    END IF;
    IF v_shipment.status <> 'loaded' THEN
      RAISE EXCEPTION 'Shipment must be loaded before marking delivered';
    END IF;

    SELECT COUNT(DISTINCT slot) INTO v_photo_count
    FROM public.shipment_photos
    WHERE shipment_id = p_shipment_id AND phase = 'dropoff' AND slot <> 'extra_damage';
    IF v_photo_count < 6 THEN
      RAISE EXCEPTION 'All 6 required dropoff photos must be uploaded before marking delivered (found %)', v_photo_count;
    END IF;

    SELECT * INTO v_cmr FROM public.transport_documents
    WHERE shipment_id = p_shipment_id AND doc_type = 'cmr'
    ORDER BY created_at DESC LIMIT 1;
    IF v_cmr.id IS NULL OR v_cmr.dropoff_consignee_signature_path IS NULL THEN
      RAISE EXCEPTION 'Dropoff consignee CMR signature is required before marking delivered';
    END IF;

    UPDATE public.shipments
    SET status = 'delivered', delivered_at = now()
    WHERE id = p_shipment_id
    RETURNING * INTO v_shipment;
    RETURN v_shipment;
  END IF;

  RAISE EXCEPTION 'Invalid status transition to %', p_new_status;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. transport_documents: geen directe inserts meer vanuit de client.
--    Machtigingen en CMR's worden uitsluitend aangemaakt via de API-routes
--    (/api/documents/*) met de service role, ná auth-controle (zie CLAUDE.md regel 2).
--    Hiermee kan niemand een CMR-rij met zelfgekozen handtekening-paden invoegen.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "docs_insert_participants" ON public.transport_documents;

-- ----------------------------------------------------------------------------
-- 3. Dealer mag een open rit bewerken, maar niet zelf een transporteur koppelen,
--    een afgesproken prijs invullen of status-tijdstempels zetten.
--    Matchen gaat uitsluitend via accept_fixed_shipment / accept_offer.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "shipments_update_dealer_open" ON public.shipments;

CREATE POLICY "shipments_update_dealer_open"
  ON public.shipments FOR UPDATE
  TO authenticated
  USING (dealer_id = auth.uid() AND status = 'open')
  WITH CHECK (
    dealer_id = auth.uid()
    AND status = 'open'
    AND transporter_id IS NULL
    AND agreed_price_eur IS NULL
    AND matched_at IS NULL
    AND loaded_at IS NULL
    AND delivered_at IS NULL
    AND cancelled_at IS NULL
  );

-- ----------------------------------------------------------------------------
-- 4. Alleen geverifieerde transporteurs (profiles.is_verified = true)
--    mogen vaste-prijs ritten accepteren of een bod doen.
--    is_verified kan alleen door een admin/service role worden gezet
--    (trigger protect_profile_fields uit 0001).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_fixed_shipment(p_shipment_id UUID)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_verified BOOLEAN;
  v_updated public.shipments;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role, is_verified INTO v_role, v_verified FROM public.profiles WHERE id = auth.uid();
  IF v_role IS DISTINCT FROM 'transporter' THEN
    RAISE EXCEPTION 'Only transporters can accept fixed shipments';
  END IF;
  IF v_verified IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Only verified transporters can accept fixed shipments';
  END IF;

  UPDATE public.shipments
  SET
    transporter_id = auth.uid(),
    status = 'matched',
    agreed_price_eur = target_price_eur,
    matched_at = now()
  WHERE
    id = p_shipment_id
    AND status = 'open'
    AND pricing_mode = 'fixed'
    AND transporter_id IS NULL
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Shipment is no longer available or not fixed-price';
  END IF;

  RETURN v_updated;
END;
$$;

-- CREATE OR REPLACE behoudt bestaande grants, maar voor de zekerheid opnieuw:
REVOKE EXECUTE ON FUNCTION public.accept_fixed_shipment(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_fixed_shipment(UUID) TO authenticated, service_role;

DROP POLICY IF EXISTS "offers_insert_transporter" ON public.shipment_offers;

CREATE POLICY "offers_insert_transporter"
  ON public.shipment_offers FOR INSERT
  TO authenticated
  WITH CHECK (
    transporter_id = auth.uid()
    AND status = 'pending'
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
    AND EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.status = 'open' AND s.pricing_mode = 'bid')
  );

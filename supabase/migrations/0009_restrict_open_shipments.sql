-- ============================================================================
-- 0009 — Open ritten definitief afschermen (stap 2 van 2, na 0008)
--
-- PAS DRAAIEN als de live UI open ritten voor transporteurs via get_open_shipments()
-- leest (HANDOFF.md, Fase 6). Eerder draaien = transporteurs zien geen open ritten.
--
-- Daarna ziet ook een geverifieerde transporteur adres, contact, VIN, kenteken en
-- vrijgavecode pas nadat de rit aan hem gekoppeld is.
-- Idempotent. Wijzigt of verwijdert geen bestaande rijen.
-- ============================================================================

-- De bod-policy las shipments met de rechten van de bieder; die ziet de rit straks niet meer.
CREATE OR REPLACE FUNCTION public.shipment_accepts_offers(p_shipment_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shipments s
    WHERE s.id = p_shipment_id AND s.status = 'open' AND s.pricing_mode = 'bid'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.shipment_accepts_offers(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shipment_accepts_offers(UUID) TO authenticated, service_role;

DROP POLICY IF EXISTS "offers_insert_transporter" ON public.shipment_offers;
CREATE POLICY "offers_insert_transporter"
  ON public.shipment_offers FOR INSERT
  TO authenticated
  WITH CHECK (
    transporter_id = auth.uid()
    AND status = 'pending'
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
    AND public.shipment_accepts_offers(shipment_id)
  );

DROP POLICY IF EXISTS "shipments_select_visible" ON public.shipments;
CREATE POLICY "shipments_select_visible"
  ON public.shipments FOR SELECT
  TO authenticated
  USING (dealer_id = auth.uid() OR transporter_id = auth.uid());

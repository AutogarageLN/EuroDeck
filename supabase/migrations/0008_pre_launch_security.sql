-- ============================================================================
-- 0008 — Beveiliging vóór livegang (stap 1 van 2; stap 2 = 0009)
--   1. Open ritten: alleen nog voor GEVERIFIEERDE transporteurs rechtstreeks leesbaar.
--      Nieuwe RPC get_open_shipments() zonder adres, contact, VIN, kenteken en
--      vrijgavecode. find_shipments_along_route geeft geen exacte coördinaten meer
--      Beide RPC's geven alleen GEVERIFIEERDE transporteurs resultaat. Een autobedrijf
--      ziet dus niets van ritten van andere autobedrijven, en wie zich als transporteur
--      aanmeldt om mee te kijken ziet niets tot de beheerder het account verifieert.
--   2. Biedingen: een geplaatst bod is alleen nog in te trekken, niet te wijzigen.
--      accept_offer vergrendelt rit + bod en eist pricing_mode = 'bid'.
--   3. Foto's: een verplichte foto is te vervangen zolang die fase niet getekend is.
--   4. Digitale CMR uit tot een latere update: laden/afleveren kan zonder CMR-handtekening.
--   5. Eigen volmacht uploaden: kolommen source en original_filename.
--
-- Idempotent, verwijdert geen rijen (bestaande documenten krijgen source = 'generated'). Let op: 0008 opnieuw draaien NA
-- 0009 zet de ruimere policy uit 1a terug; draai 0009 er dan altijd achteraan.
-- Werkt met de huidige UI. 0009 pas draaien als de UI get_open_shipments() gebruikt.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1a. Tussenstap: niet-geverifieerde transporteurs lezen geen volledige ritten meer.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "shipments_select_visible" ON public.shipments;
CREATE POLICY "shipments_select_visible"
  ON public.shipments FOR SELECT
  TO authenticated
  USING (
    dealer_id = auth.uid()
    OR transporter_id = auth.uid()
    OR (
      status = 'open'
      AND public.current_user_role() = 'transporter'
      AND public.current_user_is_verified()
    )
  );

-- ----------------------------------------------------------------------------
-- 1b. Open ritten voor transporteurs, alleen velden die nodig zijn om te kiezen of
--     te bieden. sender_instructions ontbreekt bewust: vrije tekst kan codes bevatten.
--     Alle details volgen na de match via de gewone select op shipments.
-- ----------------------------------------------------------------------------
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
  WHERE s.status = 'open'
    AND public.current_user_role() = 'transporter'
    AND public.current_user_is_verified()
    AND (p_shipment_id IS NULL OR s.id = p_shipment_id)
  ORDER BY s.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;

REVOKE EXECUTE ON FUNCTION public.get_open_shipments(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_open_shipments(UUID, INTEGER) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 1c. Zelfde signatuur als 0001. pickup_lat/lng op 0,1 graad en distance_m op 5 km
--     afgerond: exacte waarden verraden het ophaaladres. Alleen geverifieerde transporteurs.
-- ----------------------------------------------------------------------------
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
  WHERE
    s.status = 'open'
    AND ST_DWithin(s.pickup_location, v_route_geog, v_radius)
  ORDER BY round(ST_Distance(s.pickup_location, v_route_geog) / 5000), s.created_at DESC
  LIMIT 100;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2a. Alleen de kolom status is nog door de client te wijzigen; de bestaande policy
--     offers_update_withdraw_own beperkt dat tot pending -> withdrawn.
--     Andere prijs = bod intrekken en een nieuw bod plaatsen (nieuw id).
-- ----------------------------------------------------------------------------
REVOKE UPDATE ON public.shipment_offers FROM anon, authenticated;
GRANT UPDATE (status) ON public.shipment_offers TO authenticated;

-- ----------------------------------------------------------------------------
-- 2b. accept_offer: eerst de rit, dan het bod vergrendelen (vaste volgorde, dus geen
--     deadlock bij twee gelijktijdige acceptaties) en daarna pas controleren.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_offer(p_offer_id UUID)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_shipment_id UUID;
  v_ship public.shipments;
  v_offer public.shipment_offers;
  v_updated public.shipments;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT o.shipment_id INTO v_shipment_id FROM public.shipment_offers o WHERE o.id = p_offer_id;
  IF v_shipment_id IS NULL THEN
    RAISE EXCEPTION 'Offer not found or no longer pending';
  END IF;

  SELECT * INTO v_ship FROM public.shipments s
  WHERE s.id = v_shipment_id AND s.dealer_id = auth.uid()
  FOR UPDATE;
  IF v_ship.id IS NULL OR v_ship.status <> 'open' OR v_ship.pricing_mode <> 'bid' THEN
    RAISE EXCEPTION 'Not authorized or shipment is no longer open';
  END IF;

  SELECT * INTO v_offer FROM public.shipment_offers o
  WHERE o.id = p_offer_id AND o.status = 'pending'
  FOR UPDATE;
  IF v_offer.id IS NULL THEN
    RAISE EXCEPTION 'Offer not found or no longer pending';
  END IF;

  UPDATE public.shipments
  SET
    transporter_id = v_offer.transporter_id,
    status = 'matched',
    agreed_price_eur = v_offer.price_eur,
    matched_at = now()
  WHERE id = v_ship.id
  RETURNING * INTO v_updated;

  UPDATE public.shipment_offers SET status = 'accepted' WHERE id = p_offer_id;
  UPDATE public.shipment_offers
  SET status = 'rejected'
  WHERE shipment_id = v_ship.id AND id <> p_offer_id AND status = 'pending';

  RETURN v_updated;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_offer(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_offer(UUID) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Foto vervangen. De client uploadt eerst het nieuwe bestand (nieuwe uuid in het
--    pad) en roept daarna deze RPC aan. Alleen de uploader zelf, alleen in de lopende
--    fase en alleen zolang voor die fase nog niemand de CMR heeft getekend: daarna is
--    de foto bewijs. Het oude bestand blijft in storage staan.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.replace_shipment_photo(
  p_photo_id UUID,
  p_storage_path TEXT,
  p_note TEXT DEFAULT NULL,
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS public.shipment_photos
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo public.shipment_photos;
  v_ship public.shipments;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_photo FROM public.shipment_photos p
  WHERE p.id = p_photo_id AND p.uploaded_by = auth.uid()
  FOR UPDATE;
  IF v_photo.id IS NULL THEN
    RAISE EXCEPTION 'Photo not found or not uploaded by you';
  END IF;

  SELECT * INTO v_ship FROM public.shipments s
  WHERE s.id = v_photo.shipment_id
    AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
  FOR SHARE;
  IF v_ship.id IS NULL
     OR (v_photo.phase = 'pickup' AND v_ship.status <> 'matched')
     OR (v_photo.phase = 'dropoff' AND v_ship.status <> 'loaded') THEN
    RAISE EXCEPTION 'Photo can no longer be replaced in this shipment status';
  END IF;

  -- Vergrendel de CMR-rijen, zodat er niet tegelijk getekend kan worden.
  PERFORM 1 FROM public.transport_documents d
  WHERE d.shipment_id = v_ship.id AND d.doc_type = 'cmr'
  FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM public.transport_documents d
    WHERE d.shipment_id = v_ship.id AND d.doc_type = 'cmr'
      AND CASE v_photo.phase
            WHEN 'pickup' THEN d.pickup_sender_signature_path IS NOT NULL OR d.pickup_carrier_signature_path IS NOT NULL
            ELSE d.dropoff_consignee_signature_path IS NOT NULL
          END
  ) THEN
    RAISE EXCEPTION 'Photo is locked because the CMR has already been signed for this phase';
  END IF;

  IF p_storage_path IS NULL
     OR NOT starts_with(p_storage_path, v_ship.id::text || '/' || v_photo.phase::text || '/' || v_photo.slot::text || '_')
     OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'shipment-photos' AND o.name = p_storage_path) THEN
    RAISE EXCEPTION 'New photo file not found for this shipment, phase and slot';
  END IF;

  UPDATE public.shipment_photos
  SET storage_path = p_storage_path, note = p_note, lat = p_lat, lng = p_lng, captured_at = now()
  WHERE id = v_photo.id
  RETURNING * INTO v_photo;

  RETURN v_photo;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.replace_shipment_photo(UUID, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_shipment_photo(UUID, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Digitale CMR = latere update (besluit Léon, 30-12). Eén schakelaar voor database,
--    API en UI. Staat hij uit, dan vraagt laden/afleveren geen CMR-handtekeningen meer;
--    de 6 foto's per fase blijven verplicht. Aanzetten kan later met een nieuwe migratie
--    die deze functie `SELECT true` laat teruggeven. Bestaande CMR's blijven staan.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.digital_cmr_enabled()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT false;
$$;

REVOKE EXECUTE ON FUNCTION public.digital_cmr_enabled() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.digital_cmr_enabled() TO authenticated, service_role;

-- Gelijk aan 0002, behalve: CMR-controle achter de schakelaar en de rit wordt vergrendeld.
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
  v_cmr_required BOOLEAN := public.digital_cmr_enabled();
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id FOR UPDATE;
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

    IF v_cmr_required THEN
      SELECT * INTO v_cmr FROM public.transport_documents
      WHERE shipment_id = p_shipment_id AND doc_type = 'cmr'
      ORDER BY created_at DESC LIMIT 1;
      IF v_cmr.id IS NULL OR v_cmr.pickup_sender_signature_path IS NULL OR v_cmr.pickup_carrier_signature_path IS NULL THEN
        RAISE EXCEPTION 'Pickup CMR signatures (sender and carrier) are required before marking loaded';
      END IF;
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

    IF v_cmr_required THEN
      SELECT * INTO v_cmr FROM public.transport_documents
      WHERE shipment_id = p_shipment_id AND doc_type = 'cmr'
      ORDER BY created_at DESC LIMIT 1;
      IF v_cmr.id IS NULL OR v_cmr.dropoff_consignee_signature_path IS NULL THEN
        RAISE EXCEPTION 'Dropoff consignee CMR signature is required before marking delivered';
      END IF;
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

REVOKE EXECUTE ON FUNCTION public.transition_shipment_status(UUID, public.shipment_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_shipment_status(UUID, public.shipment_status) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. Eigen (getekende) volmacht uploaden naast de gegenereerde. Toegang loopt via de
--    bestaande policies op transport_documents en bucket transport-docs: alleen de dealer
--    en de gekoppelde transporteur van de rit. Schrijven kan alleen via de API.
-- ----------------------------------------------------------------------------
ALTER TABLE public.transport_documents
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'generated',
  ADD COLUMN IF NOT EXISTS original_filename TEXT;

DO $$ BEGIN
  ALTER TABLE public.transport_documents
    ADD CONSTRAINT transport_documents_source_check
    CHECK (source = 'generated' OR (source = 'uploaded' AND doc_type = 'authorization'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

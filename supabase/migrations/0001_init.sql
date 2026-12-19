-- ============================================================================
-- EuroDeck MVP — Supabase Migration 0001_init.sql
-- PostgreSQL + PostGIS + RLS + Storage + Realtime + Demo Seed
-- ============================================================================

-- 1. Extensions
-- Let op: indien PostGIS al via Supabase Dashboard onder schema 'extensions' is aangezet,
-- blijft CREATE EXTENSION IF NOT EXISTS veilig staan.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Enums
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('dealer', 'transporter');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.trailer_type AS ENUM ('single_deck', 'double_deck', 'open_multi', 'enclosed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.shipment_status AS ENUM ('open', 'matched', 'loaded', 'delivered', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.pricing_mode AS ENUM ('fixed', 'bid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.offer_status AS ENUM ('pending', 'accepted', 'rejected', 'withdrawn');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.photo_phase AS ENUM ('pickup', 'dropoff');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.photo_slot AS ENUM (
    'front_left',
    'front_right',
    'rear_left',
    'rear_right',
    'dashboard_odometer',
    'existing_damage',
    'extra_damage'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.doc_type AS ENUM ('authorization', 'cmr');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.doc_lang AS ENUM ('nl', 'de', 'en');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Utility trigger functions
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Voorkomt dat een gebruiker via de client zelf zijn rol of verificatiestatus aanpast
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    IF NEW.id <> OLD.id OR NEW.role <> OLD.role OR NEW.is_verified <> OLD.is_verified THEN
      RAISE EXCEPTION 'Cannot modify immutable profile fields (id, role, is_verified)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Tables

-- 4.1 Profiles (1-op-1 met auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  vat_number TEXT,
  kvk_number TEXT,
  street TEXT,
  postal_code TEXT,
  city TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'NL',
  default_signature_path TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_profiles_protect
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- Automatisch profiel aanmaken bij Supabase signup
-- Verwacht raw_user_meta_data JSON bijv.: { "role": "transporter", "company_name": "Demo Transport B.V." }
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

  INSERT INTO public.profiles (id, role, company_name, contact_name, email)
  VALUES (
    NEW.id,
    v_role,
    COALESCE(NEW.raw_user_meta_data->>'company_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'contact_name', ''),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4.2 Driver availability (live markers op Europa-kaart)
-- Opmerking: driver_id is nullable UITSLUITEND wanneer is_demo = true, zodat
-- dummy-chauffeurs op de testkaart direct werken zonder auth.users handmatig te vullen.
CREATE TABLE IF NOT EXISTS public.driver_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  demo_company_name TEXT,
  demo_driver_name TEXT,
  current_label TEXT NOT NULL, -- bijv. "Utrecht, NL"
  current_location GEOGRAPHY(POINT, 4326) NOT NULL,
  destination_label TEXT,      -- bijv. "Eindhoven, NL"
  destination_location GEOGRAPHY(POINT, 4326),
  free_spots SMALLINT NOT NULL CHECK (free_spots BETWEEN 1 AND 12),
  max_weight_kg INTEGER NOT NULL CHECK (max_weight_kg BETWEEN 500 AND 40000),
  trailer_type public.trailer_type NOT NULL DEFAULT 'single_deck',
  has_winch BOOLEAN NOT NULL DEFAULT false,
  truck_plate TEXT,
  note TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_driver_or_demo CHECK (is_demo = true OR driver_id IS NOT NULL)
);

-- Eén actieve kaart-pin per echte transporteur
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_real_driver
  ON public.driver_availability(driver_id)
  WHERE is_demo = false AND is_active = true;

CREATE INDEX IF NOT EXISTS idx_driver_avail_geo
  ON public.driver_availability USING GIST (current_location);

CREATE INDEX IF NOT EXISTS idx_driver_avail_active_expires
  ON public.driver_availability (is_active, expires_at);

CREATE TRIGGER trg_driver_availability_updated_at
  BEFORE UPDATE ON public.driver_availability
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.3 Shipments (transportopdrachten)
CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE DEFAULT ('ED-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  dealer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  transporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.shipment_status NOT NULL DEFAULT 'open',

  -- Voertuiggegevens (RDW auto-fill of handmatige fallback voor DE/BE/FR)
  vehicle_country CHAR(2) NOT NULL DEFAULT 'NL',
  license_plate TEXT,
  vin TEXT,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  color TEXT,
  weight_kg INTEGER CHECK (weight_kg IS NULL OR weight_kg BETWEEN 400 AND 15000),
  length_mm INTEGER CHECK (length_mm IS NULL OR length_mm BETWEEN 1500 AND 12000),
  is_running BOOLEAN NOT NULL DEFAULT true,
  requires_winch BOOLEAN NOT NULL DEFAULT false,
  rdw_verified BOOLEAN NOT NULL DEFAULT false,

  -- Ophaaladres (afzender)
  pickup_company TEXT,
  pickup_address TEXT NOT NULL,
  pickup_city TEXT NOT NULL,
  pickup_postal_code TEXT,
  pickup_country CHAR(2) NOT NULL DEFAULT 'NL',
  pickup_contact_name TEXT,
  pickup_contact_phone TEXT,
  pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
  pickup_window_start TIMESTAMPTZ,
  pickup_window_end TIMESTAMPTZ,

  -- Afleveradres (ontvanger)
  dropoff_company TEXT,
  dropoff_address TEXT NOT NULL,
  dropoff_city TEXT NOT NULL,
  dropoff_postal_code TEXT,
  dropoff_country CHAR(2) NOT NULL DEFAULT 'NL',
  dropoff_contact_name TEXT,
  dropoff_contact_phone TEXT,
  dropoff_location GEOGRAPHY(POINT, 4326) NOT NULL,
  dropoff_window_end TIMESTAMPTZ,

  -- Prijs & instructies
  pricing_mode public.pricing_mode NOT NULL DEFAULT 'fixed',
  target_price_eur NUMERIC(10, 2) CHECK (target_price_eur IS NULL OR target_price_eur >= 0),
  agreed_price_eur NUMERIC(10, 2) CHECK (agreed_price_eur IS NULL OR agreed_price_eur >= 0),
  sender_instructions TEXT,

  matched_at TIMESTAMPTZ,
  loaded_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shipments_dealer ON public.shipments(dealer_id);
CREATE INDEX IF NOT EXISTS idx_shipments_transporter ON public.shipments(transporter_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON public.shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipments_pickup_geo ON public.shipments USING GIST (pickup_location);
CREATE INDEX IF NOT EXISTS idx_shipments_dropoff_geo ON public.shipments USING GIST (dropoff_location);

CREATE TRIGGER trg_shipments_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.4 Shipment offers (biedingen wanneer pricing_mode = 'bid')
CREATE TABLE IF NOT EXISTS public.shipment_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  transporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  price_eur NUMERIC(10, 2) NOT NULL CHECK (price_eur > 0),
  proposed_pickup_at TIMESTAMPTZ,
  message TEXT,
  status public.offer_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_pending_offer_per_driver
  ON public.shipment_offers(shipment_id, transporter_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_offers_shipment ON public.shipment_offers(shipment_id);
CREATE INDEX IF NOT EXISTS idx_offers_transporter ON public.shipment_offers(transporter_id);

-- 4.5 Shipment photos (6 verplichte slots + extra schadefoto's per fase)
CREATE TABLE IF NOT EXISTS public.shipment_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  phase public.photo_phase NOT NULL,
  slot public.photo_slot NOT NULL,
  storage_path TEXT NOT NULL,
  note TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_required_photo_slot
  ON public.shipment_photos(shipment_id, phase, slot)
  WHERE slot <> 'extra_damage';

CREATE INDEX IF NOT EXISTS idx_photos_shipment_phase ON public.shipment_photos(shipment_id, phase);

-- 4.6 Transport documents (afhaalmachtigingen & digitale CMR's)
CREATE TABLE IF NOT EXISTS public.transport_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  doc_type public.doc_type NOT NULL,
  doc_number TEXT NOT NULL UNIQUE,
  language public.doc_lang NOT NULL DEFAULT 'nl',
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb, -- immutable snapshot (24 CMR-vakken / machtigingsvelden)
  pdf_storage_path TEXT,
  reservations_box18 TEXT,
  special_agreements_box19 TEXT,

  -- Handtekeningen & GPS-bewijs laden
  pickup_sender_name TEXT,
  pickup_sender_signature_path TEXT,
  pickup_carrier_name TEXT,
  pickup_carrier_signature_path TEXT,
  pickup_signed_at TIMESTAMPTZ,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,

  -- Handtekening & GPS-bewijs lossen
  dropoff_consignee_name TEXT,
  dropoff_consignee_signature_path TEXT,
  dropoff_signed_at TIMESTAMPTZ,
  dropoff_lat DOUBLE PRECISION,
  dropoff_lng DOUBLE PRECISION,

  -- AVG-safe extra velden uitsluitend voor authorization
  auth_truck_plate TEXT,
  auth_driver_full_name TEXT,
  auth_id_note TEXT, -- bijv. "ID ter plaatse getoond" of laatste 4 tekens, NOOIT BSN/kopie

  emailed_to TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_docs_shipment ON public.transport_documents(shipment_id);
CREATE INDEX IF NOT EXISTS idx_docs_type ON public.transport_documents(doc_type);

CREATE TRIGGER trg_transport_docs_updated_at
  BEFORE UPDATE ON public.transport_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. RPC Functions (PostGIS queries & veilige state-transities)

-- 5.1 Live Europa-kaart query (geeft NOOIT persoonlijke e-mail, KvK of handtekening terug)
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
    auth.uid() IS NOT NULL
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

-- 5.2 Open ritten vinden binnen X meter van een route-LineString (GeoJSON)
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
DECLARE
  v_route_geog GEOGRAPHY;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_route_geog := ST_SetSRID(ST_GeomFromGeoJSON(route_geojson), 4326)::geography;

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
    ST_Y(s.pickup_location::geometry) AS pickup_lat,
    ST_X(s.pickup_location::geometry) AS pickup_lng,
    s.dropoff_city,
    s.dropoff_country,
    s.pricing_mode,
    s.target_price_eur,
    ST_Distance(s.pickup_location, v_route_geog) AS distance_m
  FROM public.shipments s
  WHERE
    s.status = 'open'
    AND ST_DWithin(s.pickup_location, v_route_geog, radius_meters)
  ORDER BY distance_m ASC
  LIMIT 100;
END;
$$;

-- 5.3 Atomisch accepteren van een vaste-prijs rit door een transporteur
CREATE OR REPLACE FUNCTION public.accept_fixed_shipment(p_shipment_id UUID)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_updated public.shipments;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF v_role IS DISTINCT FROM 'transporter' THEN
    RAISE EXCEPTION 'Only transporters can accept fixed shipments';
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

-- 5.4 Atomisch accepteren van een bod door de handelaar
CREATE OR REPLACE FUNCTION public.accept_offer(p_offer_id UUID)
RETURNS public.shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_offer public.shipment_offers;
  v_updated public.shipments;
BEGIN
  SELECT * INTO v_offer FROM public.shipment_offers WHERE id = p_offer_id AND status = 'pending';
  IF v_offer.id IS NULL THEN
    RAISE EXCEPTION 'Offer not found or no longer pending';
  END IF;

  UPDATE public.shipments
  SET
    transporter_id = v_offer.transporter_id,
    status = 'matched',
    agreed_price_eur = v_offer.price_eur,
    matched_at = now()
  WHERE
    id = v_offer.shipment_id
    AND dealer_id = auth.uid()
    AND status = 'open'
  RETURNING * INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Not authorized or shipment is no longer open';
  END IF;

  UPDATE public.shipment_offers SET status = 'accepted' WHERE id = p_offer_id;
  UPDATE public.shipment_offers
  SET status = 'rejected'
  WHERE shipment_id = v_offer.shipment_id AND id <> p_offer_id AND status = 'pending';

  RETURN v_updated;
END;
$$;

-- 5.5 Gevalideerde statustransitie (met verplichte 6-foto gate voor loaded/delivered)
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
  SELECT * INTO v_shipment FROM public.shipments WHERE id = p_shipment_id;
  IF v_shipment.id IS NULL THEN
    RAISE EXCEPTION 'Shipment not found';
  END IF;

  IF p_new_status = 'cancelled' THEN
    IF auth.uid() <> v_shipment.dealer_id THEN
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
    IF auth.uid() <> v_shipment.transporter_id THEN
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
    IF auth.uid() <> v_shipment.transporter_id THEN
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

-- 6. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transport_documents ENABLE ROW LEVEL SECURITY;

-- Profiles: eigen profiel of tegenpartij in een gezamenlijke rit
CREATE POLICY "profiles_select_own_or_counterpart"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE (s.dealer_id = auth.uid() AND s.transporter_id = profiles.id)
         OR (s.transporter_id = auth.uid() AND s.dealer_id = profiles.id)
    )
  );

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Driver availability: actieve niet-verlopen pins zichtbaar voor ingelogden
CREATE POLICY "driver_avail_select_active_or_own"
  ON public.driver_availability FOR SELECT
  TO authenticated
  USING (
    driver_id = auth.uid()
    OR (is_active = true AND expires_at > now())
  );

CREATE POLICY "driver_avail_insert_own"
  ON public.driver_availability FOR INSERT
  TO authenticated
  WITH CHECK (
    is_demo = false
    AND driver_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'transporter')
  );

CREATE POLICY "driver_avail_update_own"
  ON public.driver_availability FOR UPDATE
  TO authenticated
  USING (is_demo = false AND driver_id = auth.uid())
  WITH CHECK (is_demo = false AND driver_id = auth.uid());

CREATE POLICY "driver_avail_delete_own"
  ON public.driver_availability FOR DELETE
  TO authenticated
  USING (is_demo = false AND driver_id = auth.uid());

-- Shipments
CREATE POLICY "shipments_select_visible"
  ON public.shipments FOR SELECT
  TO authenticated
  USING (
    dealer_id = auth.uid()
    OR transporter_id = auth.uid()
    OR (
      status = 'open'
      AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'transporter')
    )
  );

CREATE POLICY "shipments_insert_dealer"
  ON public.shipments FOR INSERT
  TO authenticated
  WITH CHECK (
    dealer_id = auth.uid()
    AND status = 'open'
    AND transporter_id IS NULL
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'dealer')
  );

CREATE POLICY "shipments_update_dealer_open"
  ON public.shipments FOR UPDATE
  TO authenticated
  USING (dealer_id = auth.uid() AND status = 'open')
  WITH CHECK (dealer_id = auth.uid() AND status = 'open');

-- Offers
CREATE POLICY "offers_select_participants"
  ON public.shipment_offers FOR SELECT
  TO authenticated
  USING (
    transporter_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.dealer_id = auth.uid())
  );

CREATE POLICY "offers_insert_transporter"
  ON public.shipment_offers FOR INSERT
  TO authenticated
  WITH CHECK (
    transporter_id = auth.uid()
    AND status = 'pending'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'transporter')
    AND EXISTS (SELECT 1 FROM public.shipments s WHERE s.id = shipment_id AND s.status = 'open' AND s.pricing_mode = 'bid')
  );

CREATE POLICY "offers_update_withdraw_own"
  ON public.shipment_offers FOR UPDATE
  TO authenticated
  USING (transporter_id = auth.uid() AND status = 'pending')
  WITH CHECK (transporter_id = auth.uid() AND status IN ('pending', 'withdrawn'));

-- Photos
CREATE POLICY "photos_select_participants"
  ON public.shipment_photos FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
    )
  );

CREATE POLICY "photos_insert_participants"
  ON public.shipment_photos FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
        AND s.status IN ('matched', 'loaded')
    )
  );

-- Transport documents (wijzigingen verlopen primair via server API routes)
CREATE POLICY "docs_select_participants"
  ON public.transport_documents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
    )
  );

CREATE POLICY "docs_insert_participants"
  ON public.transport_documents FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
    )
  );

-- 7. Storage Buckets (alle 3 private) & Policies
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('shipment-photos', 'shipment-photos', false),
  ('signatures', 'signatures', false),
  ('transport-docs', 'transport-docs', false)
ON CONFLICT (id) DO NOTHING;

-- Helper check: eerste folder in bucket is shipment_id (bijv. {shipment_id}/pickup/front_left_uuid.jpg)
CREATE POLICY "storage_shipment_photos_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'shipment-photos'
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id::text = (storage.foldername(name))[1]
        AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
    )
  );

CREATE POLICY "storage_shipment_photos_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'shipment-photos'
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id::text = (storage.foldername(name))[1]
        AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
        AND s.status IN ('matched', 'loaded')
    )
  );

CREATE POLICY "storage_signatures_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'signatures'
    AND (
      ((storage.foldername(name))[1] = 'defaults' AND name = 'defaults/' || auth.uid()::text || '.png')
      OR EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
      )
    )
  );

CREATE POLICY "storage_signatures_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'signatures'
    AND (
      ((storage.foldername(name))[1] = 'defaults' AND name = 'defaults/' || auth.uid()::text || '.png')
      OR EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
      )
    )
  );

CREATE POLICY "storage_transport_docs_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'transport-docs'
    AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id::text = (storage.foldername(name))[1]
        AND (s.dealer_id = auth.uid() OR s.transporter_id = auth.uid())
    )
  );

-- 8. Realtime aanzetten op driver_availability
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'driver_availability'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.driver_availability;
  END IF;
END $$;

-- 9. Seed: 12 fictieve demo-chauffeurs verspreid over Europa (direct zichtbaar op /map)
DELETE FROM public.driver_availability WHERE is_demo = true;

INSERT INTO public.driver_availability (
  is_demo, demo_company_name, demo_driver_name,
  current_label, current_location,
  destination_label, destination_location,
  free_spots, max_weight_kg, trailer_type, has_winch, truck_plate, note, expires_at
)
VALUES
  (true, 'Brabant AutoLift B.V.', 'Mark van D.', 'Eindhoven, NL', ST_GeogFromText('SRID=4326;POINT(5.4697 51.4416)'), 'Düsseldorf, DE', ST_GeogFromText('SRID=4326;POINT(6.7735 51.2277)'), 1, 2400, 'single_deck', true, 'V-123-AB', 'Kan evt. lage sportwagen mee', now() + interval '7 days'),
  (true, 'Schelde Trans', 'Jeroen P.', 'Antwerpen, BE', ST_GeogFromText('SRID=4326;POINT(4.4025 51.2194)'), 'Utrecht, NL', ST_GeogFromText('SRID=4326;POINT(5.1214 52.0907)'), 2, 2600, 'double_deck', true, '1-ABC-456', 'Middagrit richting Midden-NL', now() + interval '7 days'),
  (true, 'Ruhr Car Logistics', 'Thomas K.', 'Duisburg, DE', ST_GeogFromText('SRID=4326;POINT(6.7623 51.4344)'), 'Rotterdam, NL', ST_GeogFromText('SRID=4326;POINT(4.4777 51.9244)'), 3, 2800, 'open_multi', true, 'DU-CL-408', '3 plekken vrij op terugweg A3/A12', now() + interval '7 days'),
  (true, 'Bayern Express Auto', 'Stefan M.', 'München, DE', ST_GeogFromText('SRID=4326;POINT(11.5820 48.1351)'), 'Arnhem, NL', ST_GeogFromText('SRID=4326;POINT(5.8987 51.9851)'), 2, 3100, 'open_multi', true, 'M-BE-882', 'Vertrekt donderdagochtend via A3', now() + interval '7 days'),
  (true, 'Hesse Vehicle Move', 'Daniel R.', 'Frankfurt, DE', ST_GeogFromText('SRID=4326;POINT(8.6821 50.1109)'), 'Breda, NL', ST_GeogFromText('SRID=4326;POINT(4.7683 51.5719)'), 1, 2200, 'single_deck', false, 'F-VM-204', 'Alleen rijdende voertuigen', now() + interval '7 days'),
  (true, 'Elbe Carrier GmbH', 'Lukas W.', 'Hamburg, DE', ST_GeogFromText('SRID=4326;POINT(9.9937 53.5511)'), 'Zwolle, NL', ST_GeogFromText('SRID=4326;POINT(6.0830 52.5168)'), 2, 2500, 'open_multi', true, 'HH-EC-712', 'Plek tot 5,1m lengte', now() + interval '7 days'),
  (true, 'Spree AutoTransport', 'Marek N.', 'Berlijn, DE', ST_GeogFromText('SRID=4326;POINT(13.4050 52.5200)'), 'Amsterdam, NL', ST_GeogFromText('SRID=4326;POINT(4.9041 52.3676)'), 4, 2900, 'open_multi', true, 'B-AT-901', '8-lader half leeg richting west', now() + interval '7 days'),
  (true, 'Schwaben Classic Move', 'Tobias H.', 'Stuttgart, DE', ST_GeogFromText('SRID=4326;POINT(9.1829 48.7758)'), 'Maastricht, NL', ST_GeogFromText('SRID=4326;POINT(5.6910 50.8514)'), 1, 2700, 'enclosed', true, 'S-CM-550', 'Gesloten trailer, geschikt voor exclusief', now() + interval '7 days'),
  (true, 'Île-de-France Lift', 'Olivier B.', 'Parijs, FR', ST_GeogFromText('SRID=4326;POINT(2.3522 48.8566)'), 'Brussel, BE', ST_GeogFromText('SRID=4326;POINT(4.3517 50.8503)'), 2, 2400, 'double_deck', true, 'FG-442-KP', 'Dagelijkse corridor A1/E19', now() + interval '7 days'),
  (true, 'Rhône Fleet Trans', 'Antoine L.', 'Lyon, FR', ST_GeogFromText('SRID=4326;POINT(4.8357 45.7640)'), 'Luxemburg, LU', ST_GeogFromText('SRID=4326;POINT(6.1296 49.6116)'), 3, 2600, 'open_multi', true, 'HJ-901-LY', 'Via Dijon en Metz', now() + interval '7 days'),
  (true, 'Lombardia CarLine', 'Matteo G.', 'Milaan, IT', ST_GeogFromText('SRID=4326;POINT(9.1900 45.4642)'), 'München, DE', ST_GeogFromText('SRID=4326;POINT(11.5820 48.1351)'), 2, 2800, 'enclosed', true, 'MI-77312', 'Alpenroute via Brenner, gesloten vervoer', now() + interval '7 days'),
  (true, 'Vistula EuroCarrier', 'Piotr Z.', 'Poznań, PL', ST_GeogFromText('SRID=4326;POINT(16.9252 52.4064)'), 'Venlo, NL', ST_GeogFromText('SRID=4326;POINT(6.1724 51.3704)'), 5, 3000, 'open_multi', true, 'PO-94K2L', 'Doorlopende ritten NL/DE/PL', now() + interval '7 days');

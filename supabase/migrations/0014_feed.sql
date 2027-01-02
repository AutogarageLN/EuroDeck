-- ============================================================================
-- 0014: feed met updates en herinneringen, per rol
--
-- De feed wordt bij het openen berekend uit bestaande ritten, biedingen, documenten,
-- aviso's en beschikbaarheid. Er worden geen berichten opgeslagen en er hangen geen
-- triggers aan ritten, dus de feed kan een rit nooit blokkeren, is meteen gevuld en een
-- herinnering verdwijnt vanzelf zodra het werk gedaan is.
--
-- Wie ziet wat (zelfde grenzen als 0008 t/m 0011):
--   - eigen ritten en eigen biedingen;
--   - autobedrijf, goedgekeurd: vrije plekken van goedgekeurde transporteurs;
--   - transporteur, goedgekeurd: nieuwe open ritten van goedgekeurde autobedrijven,
--     met bedrijfsnaam en plaats, zonder adres, contact, VIN, kenteken of vrijgavecode.
--   Een autobedrijf krijgt nooit iets te zien van een ander autobedrijf.
--
-- Vereist 0013. Idempotent, wijzigt of verwijdert geen bestaande rijen.
-- ============================================================================

-- Tot wanneer iemand zijn feed heeft gezien. Alleen via de functies hieronder te benaderen.
CREATE TABLE IF NOT EXISTS public.feed_seen (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE public.feed_seen ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.feed_seen FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.feed_seen TO service_role;

-- ----------------------------------------------------------------------------
-- Gedeelde ritvelden. Bewust alleen wat een transporteur ook vóór de match mag zien.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.feed_shipment_data(s public.shipments)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'reference_code', s.reference_code, 'make', s.make, 'model', s.model,
    'pickup_city', s.pickup_city, 'pickup_country', s.pickup_country,
    'dropoff_city', s.dropoff_city, 'dropoff_country', s.dropoff_country
  );
$$;
REVOKE EXECUTE ON FUNCTION public.feed_shipment_data(public.shipments) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Alle updates van de ingelogde gebruiker, laatste 30 dagen. Eigen handelingen staan er
-- niet in. Intern: clients gebruiken get_feed_updates().
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.feed_updates_all()
RETURNS TABLE (id TEXT, type TEXT, at TIMESTAMPTZ, shipment_id UUID, data JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT p.id, p.role, p.is_verified FROM public.profiles p WHERE p.id = auth.uid()
  ),
  items AS (
    -- Autobedrijf: voortgang van eigen ritten
    SELECT e.type || ':' || s.id AS id, e.type, e.at, s.id AS shipment_id,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', t.company_name) AS data
    FROM me
    JOIN public.shipments s ON s.dealer_id = me.id
    JOIN public.profiles t ON t.id = s.transporter_id
    CROSS JOIN LATERAL (VALUES
      ('shipment_accepted', CASE WHEN s.pricing_mode = 'fixed' THEN s.matched_at END),
      ('shipment_loaded', s.loaded_at),
      ('shipment_delivered', s.delivered_at)
    ) AS e(type, at)
    WHERE me.role = 'dealer'

    UNION ALL
    -- Autobedrijf: bod ontvangen
    SELECT 'offer_received:' || o.id, 'offer_received', o.created_at, s.id,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', t.company_name, 'price_eur', o.price_eur)
    FROM me
    JOIN public.shipments s ON s.dealer_id = me.id
    JOIN public.shipment_offers o ON o.shipment_id = s.id AND o.status <> 'withdrawn'
    JOIN public.profiles t ON t.id = o.transporter_id
    WHERE me.role = 'dealer'

    UNION ALL
    -- Autobedrijf: vrije plekken. Eén bericht per transporteur, met alleen wat ook op de kaart staat.
    SELECT 'driver_available:' || da.id, 'driver_available', da.updated_at, NULL,
           jsonb_build_object(
             'company_name', t.company_name, 'from_label', da.current_label, 'to_label', da.destination_label,
             'free_spots', da.free_spots, 'departure_date', da.departure_date, 'arrival_date', da.arrival_date)
    FROM me
    JOIN public.driver_availability da ON NOT da.is_demo AND da.is_active AND da.expires_at > now()
    JOIN public.profiles t ON t.id = da.driver_id AND t.is_verified AND t.role = 'transporter'
    WHERE me.role = 'dealer' AND me.is_verified

    UNION ALL
    -- Transporteur: uitslag van een eigen bod. Wie de rit wel kreeg, staat er niet bij.
    SELECT e.type || ':' || o.id, e.type, e.at, CASE WHEN s.transporter_id = me.id THEN s.id END,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', d.company_name, 'price_eur', o.price_eur)
    FROM me
    JOIN public.shipment_offers o ON o.transporter_id = me.id
    JOIN public.shipments s ON s.id = o.shipment_id
    JOIN public.profiles d ON d.id = s.dealer_id
    CROSS JOIN LATERAL (VALUES
      ('offer_accepted', CASE WHEN o.status = 'accepted' THEN s.matched_at END),
      ('offer_rejected', CASE WHEN o.status = 'rejected' THEN s.matched_at END),
      -- Geannuleerd terwijl het bod nog openstond (anders meldt het blok hieronder het).
      ('shipment_cancelled', CASE WHEN o.status = 'pending' AND s.transporter_id IS NULL THEN s.cancelled_at END)
    ) AS e(type, at)
    WHERE me.role = 'transporter'

    UNION ALL
    -- Transporteur: toegewezen rit geannuleerd
    SELECT 'shipment_cancelled:' || s.id, 'shipment_cancelled', s.cancelled_at, s.id,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', d.company_name)
    FROM me
    JOIN public.shipments s ON s.transporter_id = me.id
    JOIN public.profiles d ON d.id = s.dealer_id
    WHERE me.role = 'transporter'

    UNION ALL
    -- Transporteur: machtiging klaar of ingetrokken
    SELECT e.type || ':' || doc.id, e.type, e.at, s.id,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', d.company_name, 'doc_number', doc.doc_number)
    FROM me
    JOIN public.shipments s ON s.transporter_id = me.id
    JOIN public.transport_documents doc ON doc.shipment_id = s.id AND doc.doc_type = 'authorization' AND doc.created_by <> me.id
    JOIN public.profiles d ON d.id = s.dealer_id
    CROSS JOIN LATERAL (VALUES
      ('authorization_ready', CASE WHEN doc.revoked_at IS NULL THEN doc.created_at END),
      ('authorization_revoked', doc.revoked_at)
    ) AS e(type, at)
    WHERE me.role = 'transporter'

    UNION ALL
    -- Transporteur: nieuwe open ritten van de laatste 7 dagen
    SELECT 'shipment_new:' || s.id, 'shipment_new', s.created_at, s.id,
           public.feed_shipment_data(s) || jsonb_build_object(
             'company_name', d.company_name, 'pricing_mode', s.pricing_mode,
             'price_eur', CASE WHEN s.pricing_mode = 'fixed' THEN s.target_price_eur END)
    FROM me
    JOIN public.shipments s ON s.status = 'open' AND s.created_at > now() - interval '7 days'
    JOIN public.profiles d ON d.id = s.dealer_id AND d.is_verified
    WHERE me.role = 'transporter' AND me.is_verified

    UNION ALL
    -- Beide: de ander heeft het ophalen aangemeld bij de ophaallocatie
    SELECT 'aviso_sent:' || a.id, 'aviso_sent', a.created_at, s.id,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', other.company_name, 'planned_pickup_at', a.planned_pickup_at)
    FROM me
    JOIN public.shipments s ON me.id IN (s.dealer_id, s.transporter_id)
    JOIN public.shipment_avisos a ON a.shipment_id = s.id AND a.status = 'sent' AND a.sent_by <> me.id
    JOIN public.profiles other ON other.id = a.sent_by

    UNION ALL
    -- Beide: uitslag van de bedrijfscontrole
    SELECT 'company_' || c.status || ':' || c.id, 'company_' || c.status, c.reviewed_at, NULL, '{}'::jsonb
    FROM me
    JOIN public.company_documents c ON c.user_id = me.id AND c.status IN ('approved', 'rejected')
  )
  -- <= now(): created_at is door de client mee te geven, een datum in de toekomst zou bovenaan blijven staan.
  SELECT i.id, i.type, i.at, i.shipment_id, i.data
  FROM items i
  WHERE i.at <= now() AND i.at > now() - interval '30 days';
$$;
REVOKE EXECUTE ON FUNCTION public.feed_updates_all() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Nieuwste eerst. Volgende pagina: at en id van het laatste bericht meegeven.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_feed_updates(
  p_limit INTEGER DEFAULT 30,
  p_before_at TIMESTAMPTZ DEFAULT NULL,
  p_before_id TEXT DEFAULT NULL
)
RETURNS TABLE (id TEXT, type TEXT, at TIMESTAMPTZ, shipment_id UUID, data JSONB, is_new BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.id, f.type, f.at, f.shipment_id, f.data,
         f.at > COALESCE((SELECT fs.seen_at FROM public.feed_seen fs WHERE fs.user_id = auth.uid()), '-infinity')
  FROM public.feed_updates_all() f
  WHERE p_before_at IS NULL OR (f.at, f.id) < (p_before_at, COALESCE(p_before_id, ''))
  ORDER BY f.at DESC, f.id DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100);
$$;

-- ----------------------------------------------------------------------------
-- Herinneringen: wat nu nog open staat. due_at = het moment waar het om gaat (mag NULL zijn).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_feed_reminders()
RETURNS TABLE (id TEXT, type TEXT, due_at TIMESTAMPTZ, is_late BOOLEAN, shipment_id UUID, data JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT p.id, p.role FROM public.profiles p WHERE p.id = auth.uid()
  ),
  mine AS (
    SELECT s.*, me.role AS my_role,
           COALESCE(s.pickup_window_end, s.pickup_window_start) AS pickup_due,
           public.feed_shipment_data(s) || jsonb_build_object('company_name', other.company_name) AS feed_data,
           EXISTS (SELECT 1 FROM public.transport_documents d
                   WHERE d.shipment_id = s.id AND d.doc_type = 'authorization' AND d.revoked_at IS NULL) AS has_authorization
    FROM me
    JOIN public.shipments s
      ON (me.role = 'dealer' AND s.dealer_id = me.id) OR (me.role = 'transporter' AND s.transporter_id = me.id)
    LEFT JOIN public.profiles other
      ON other.id = CASE WHEN me.role = 'dealer' THEN s.transporter_id ELSE s.dealer_id END
    WHERE s.status IN ('open', 'matched', 'loaded')
  ),
  items AS (
    -- Autobedrijf: biedingen wachten op een keuze
    SELECT 'offers_waiting' AS type, NULL::timestamptz AS due_at, m.id AS shipment_id,
           m.feed_data || jsonb_build_object('count', o.n, 'price_eur', o.lowest) AS data
    FROM mine m
    CROSS JOIN LATERAL (
      SELECT count(*) AS n, min(price_eur) AS lowest FROM public.shipment_offers
      WHERE shipment_id = m.id AND status = 'pending'
    ) o
    WHERE m.my_role = 'dealer' AND m.status = 'open' AND o.n > 0

    UNION ALL
    -- Autobedrijf: ophaalmoment nadert of is voorbij en er is nog geen transporteur
    SELECT 'no_transporter', m.pickup_due, m.id, m.feed_data
    FROM mine m
    WHERE m.my_role = 'dealer' AND m.status = 'open' AND m.pickup_due < now() + interval '24 hours'

    UNION ALL
    -- Autobedrijf: direct na de match. Transporteur: pas vanaf 24 uur voor het ophalen.
    SELECT 'authorization_missing', m.pickup_due, m.id, m.feed_data
    FROM mine m
    WHERE m.status = 'matched' AND NOT m.has_authorization
      AND (m.my_role = 'dealer' OR m.pickup_due < now() + interval '24 hours')

    UNION ALL
    -- Transporteur: de locatie vraagt een aanmelding vooraf en die is er nog niet
    SELECT 'aviso_missing', m.pickup_due - make_interval(hours => l.aviso_hours), m.id,
           m.feed_data || jsonb_build_object('aviso_hours', l.aviso_hours)
    FROM mine m
    JOIN public.locations l ON l.id = m.pickup_location_id AND l.aviso_hours > 0
    WHERE m.my_role = 'transporter' AND m.status = 'matched'
      AND NOT EXISTS (SELECT 1 FROM public.shipment_avisos a WHERE a.shipment_id = m.id AND a.status = 'sent')

    UNION ALL
    -- Ophalen: transporteur vanaf 24 uur vooraf, autobedrijf pas als het te laat is
    SELECT 'pickup_due', m.pickup_due, m.id, m.feed_data
    FROM mine m
    WHERE m.status = 'matched'
      AND m.pickup_due < now() + CASE WHEN m.my_role = 'transporter' THEN interval '24 hours' ELSE interval '0' END

    UNION ALL
    SELECT 'dropoff_due', m.dropoff_window_end, m.id, m.feed_data
    FROM mine m
    WHERE m.status = 'loaded'
      AND m.dropoff_window_end < now() + CASE WHEN m.my_role = 'transporter' THEN interval '24 hours' ELSE interval '0' END

    UNION ALL
    -- Transporteur: staat sinds kort niet meer op de kaart
    SELECT 'availability_expired', da.expires_at, NULL, jsonb_build_object('from_label', da.current_label)
    FROM me
    JOIN public.driver_availability da ON da.driver_id = me.id AND da.is_active
    WHERE me.role = 'transporter' AND da.expires_at <= now() AND da.expires_at > now() - interval '7 days'
  )
  SELECT i.type || ':' || COALESCE(i.shipment_id::text, 'me'), i.type, i.due_at, COALESCE(i.due_at < now(), false), i.shipment_id, i.data
  FROM items i
  ORDER BY i.due_at NULLS LAST, i.type, i.shipment_id
  LIMIT 100;
$$;

-- Voor het bolletje in het menu.
CREATE OR REPLACE FUNCTION public.get_feed_counts()
RETURNS TABLE (new_updates INTEGER, reminders INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT count(*)::integer FROM public.feed_updates_all() f
     WHERE f.at > COALESCE((SELECT fs.seen_at FROM public.feed_seen fs WHERE fs.user_id = auth.uid()), '-infinity')),
    (SELECT count(*)::integer FROM public.get_feed_reminders());
$$;

-- p_seen_at = tijdstip van het nieuwste getoonde bericht, zodat iets wat intussen binnenkwam nieuw blijft.
CREATE OR REPLACE FUNCTION public.mark_feed_seen(p_seen_at TIMESTAMPTZ)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  INSERT INTO public.feed_seen AS fs (user_id, seen_at)
  VALUES (auth.uid(), LEAST(p_seen_at, now()))
  ON CONFLICT (user_id) DO UPDATE SET seen_at = GREATEST(fs.seen_at, EXCLUDED.seen_at);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_feed_updates(INTEGER, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_feed_reminders() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_feed_counts() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_feed_seen(TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feed_updates(INTEGER, TIMESTAMPTZ, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_feed_reminders() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_feed_counts() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_feed_seen(TIMESTAMPTZ) TO authenticated, service_role;

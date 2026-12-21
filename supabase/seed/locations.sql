-- ============================================================================
-- Seed: publieke locatiecatalogus (compounds / terminals)
--
-- Handmatig draaien in de Supabase SQL Editor (service role), NA 0005.
-- Regels:
--   * Alleen gegevens uit openbare bronnen van de locatie zelf; source_url verplicht.
--   * Niets overnemen uit andere transportportals.
--   * Onbekend = NULL. Coördinaten pas invullen na geocoding/controle.
--   * verified_at pas zetten nadat iemand de gegevens bij de locatie heeft gecheckt.
-- Upsert op slug, dus veilig om opnieuw te draaien.
-- ============================================================================

INSERT INTO public.locations (
  slug, location_type, name, operator, address, postal_code, city, country_code,
  timezone, opening_hours, aviso_hours, aviso_email, planning_url,
  pickup_code_required, pickup_code_hint, notes, source_url
) VALUES
(
  'blg-autoterminal-bremerhaven', 'port_terminal', 'BLG AutoTerminal Bremerhaven', 'BLG Logistics',
  'Senator-Borttscheller-Straße 1', '27568', 'Bremerhaven', 'DE',
  'Europe/Berlin', NULL, NULL, NULL, NULL,
  true, 'Vrijgave via rederij/importeur; aanmelden bij de Pre-Gate.',
  'Openingstijden en Pre-Gate-procedure staan als PDF op de website van BLG; nog overnemen en controleren.',
  'https://www.blg-logistics.com/en/sites-germany/bremerhaven'
),
(
  'atc-pickup-weeze', 'compound', 'ATC Pick-up Weeze', 'Automotive Trade Center',
  'Flughafen Ring 8', '47652', 'Weeze', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","17:00"]],"tue":[["09:00","17:00"]],"wed":[["09:00","17:00"]],"thu":[["09:00","17:00"]],"fri":[["09:00","17:00"]],"sat":[],"sun":[]}'::jsonb,
  NULL, NULL, NULL,
  true, 'De ophaalmelding van ATC noemt de compound en de vrijgave.',
  'Tijden zijn de servicetijden van ATC; per compound nog bevestigen.',
  'https://www.automotivetradecenter.com/atc-pick-up-is-moving-to-weeze-germany'
)
ON CONFLICT (slug) DO UPDATE SET
  location_type = EXCLUDED.location_type,
  name = EXCLUDED.name,
  operator = EXCLUDED.operator,
  address = EXCLUDED.address,
  postal_code = EXCLUDED.postal_code,
  city = EXCLUDED.city,
  country_code = EXCLUDED.country_code,
  timezone = EXCLUDED.timezone,
  opening_hours = EXCLUDED.opening_hours,
  pickup_code_required = EXCLUDED.pickup_code_required,
  pickup_code_hint = EXCLUDED.pickup_code_hint,
  notes = EXCLUDED.notes,
  source_url = EXCLUDED.source_url;

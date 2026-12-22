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
),
(
  'openlane-hub-raamsdonksveer', 'compound', 'OPENLANE hub Raamsdonksveer', 'OPENLANE',
  'Ramgatseweg 61', '4941 VN', 'Raamsdonksveer', 'NL',
  'Europe/Amsterdam',
  '{"mon":[["08:00","16:00"]],"tue":[["08:00","16:00"]],"wed":[["08:00","16:00"]],"thu":[["08:00","16:00"]],"fri":[["08:00","16:00"]]}'::jsonb,
  24, 'raamsdonksveer@fleetport.nl', NULL,
  true, 'OPENLANE Pick-up Authorisation (PuA) nodig; minimaal 24 uur vooraf aanmelden.',
  'Bron is een ongedateerd OPENLANE-overzicht; tijden en adres vóór vertrek bevestigen. Ophalen binnen 14 dagen na de Pick-up Authorisation.',
  'https://cms.openlane.eu/docs/default-source/default-document-library/hub-opening-hours.pdf'
),
(
  'openlane-hub-bilzen', 'compound', 'OPENLANE hub Bilzen', 'OPENLANE',
  'Kruisbosstraat 3', '3740', 'Bilzen', 'BE',
  'Europe/Brussels',
  '{"mon":[["07:00","17:00"]],"tue":[["07:00","17:00"]],"wed":[["07:00","17:00"]],"thu":[["07:00","17:00"]],"fri":[["07:00","17:00"]]}'::jsonb,
  24, 'openlane@eddiestobart.eu', NULL,
  true, 'OPENLANE Pick-up Authorisation (PuA) nodig; minimaal 24 uur vooraf aanmelden.',
  'Bron is een ongedateerd OPENLANE-overzicht; tijden en adres vóór vertrek bevestigen. Ophalen binnen 14 dagen na de Pick-up Authorisation.',
  'https://cms.openlane.eu/docs/default-source/default-document-library/hub-opening-hours.pdf'
),
(
  'openlane-hub-riedstadt', 'compound', 'OPENLANE hub Riedstadt', 'OPENLANE',
  'Römerstraße 3', '64560', 'Riedstadt', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","15:00"]]}'::jsonb,
  24, 'openlane.riedstadt@ars-altmann.de', NULL,
  true, 'OPENLANE Pick-up Authorisation (PuA) nodig; minimaal 24 uur vooraf aanmelden.',
  'Bron is een ongedateerd OPENLANE-overzicht; tijden en adres vóór vertrek bevestigen. Ophalen binnen 14 dagen na de Pick-up Authorisation.',
  'https://cms.openlane.eu/docs/default-source/default-document-library/hub-opening-hours.pdf'
),
(
  'openlane-hub-moenchengladbach', 'compound', 'OPENLANE hub Mönchengladbach', 'OPENLANE',
  'Hamburgring 48', '41179', 'Mönchengladbach', 'DE',
  'Europe/Berlin',
  '{"mon":[["08:00","16:30"]],"tue":[["08:00","16:30"]],"wed":[["08:00","16:30"]],"thu":[["08:00","16:30"]],"fri":[["08:00","16:30"]]}'::jsonb,
  24, 'openlane@kraftverkehr-kempers.de', NULL,
  true, 'OPENLANE Pick-up Authorisation (PuA) nodig; minimaal 24 uur vooraf aanmelden.',
  'Bron is een ongedateerd OPENLANE-overzicht; tijden en adres vóór vertrek bevestigen. Ophalen binnen 14 dagen na de Pick-up Authorisation.',
  'https://cms.openlane.eu/docs/default-source/default-document-library/hub-opening-hours.pdf'
),
(
  'openlane-hub-hodenhagen', 'compound', 'OPENLANE hub Hodenhagen', 'OPENLANE',
  'Lilienthalstraße 2+5', '29693', 'Hodenhagen', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","15:00"]]}'::jsonb,
  24, 'openlane.hodenhagen@ars-altmann.de', NULL,
  true, 'OPENLANE Pick-up Authorisation (PuA) nodig; minimaal 24 uur vooraf aanmelden.',
  'Bron is een ongedateerd OPENLANE-overzicht; tijden en adres vóór vertrek bevestigen. Ophalen binnen 14 dagen na de Pick-up Authorisation.',
  'https://cms.openlane.eu/docs/default-source/default-document-library/hub-opening-hours.pdf'
),
(
  'openlane-hub-amberg', 'compound', 'OPENLANE hub Amberg', 'OPENLANE',
  'Leopoldstraße 8', '92224', 'Amberg', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","15:00"]]}'::jsonb,
  24, 'fahrzeugabholung@wagner-spedition.de', NULL,
  true, 'OPENLANE Pick-up Authorisation (PuA) nodig; minimaal 24 uur vooraf aanmelden.',
  'Bron is een ongedateerd OPENLANE-overzicht; tijden en adres vóór vertrek bevestigen. Ophalen binnen 14 dagen na de Pick-up Authorisation.',
  'https://cms.openlane.eu/docs/default-source/default-document-library/hub-opening-hours.pdf'
),
(
  'autobid-oelde', 'auction', 'Autobid.de Auktionszentrum Oelde', 'Auktion & Markt AG',
  'Beckumer Straße 6', '59302', 'Oelde-Stromberg', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","16:00"]]}'::jsonb,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden zijn de tijden voor voertuigafhaling (kantoor 08:00-17:00).',
  'https://autobid.de/en/oelde'
),
(
  'autobid-rhein-ruhr', 'auction', 'Autobid.de Auktionszentrum Rhein-Ruhr (Marl)', 'Auktion & Markt AG',
  'Werrastraße 8', '45768', 'Marl', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","16:00"]]}'::jsonb,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden zijn de tijden voor voertuigafhaling (kantoor 08:00-17:00).',
  'https://autobid.de/en/rhine-ruhr'
),
(
  'autobid-hamburg', 'auction', 'Autobid.de Auktionszentrum Hamburg', 'Auktion & Markt AG',
  'Kattwykstraße 19', '21107', 'Hamburg', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","16:00"]]}'::jsonb,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden zijn de tijden voor voertuigafhaling (kantoor 08:00-17:00). Toegang tot het terrein alleen met geldig ID-bewijs en veiligheidsvest.',
  'https://autobid.de/en/hamburg'
),
(
  'autobid-frankfurt-sued', 'auction', 'Autobid.de Auktionszentrum Frankfurt-Süd (Weiterstadt)', 'Auktion & Markt AG',
  'Lagerstraße 5', '64331', 'Weiterstadt', 'DE',
  'Europe/Berlin',
  '{"mon":[["09:00","16:00"]],"tue":[["09:00","16:00"]],"wed":[["09:00","16:00"]],"thu":[["09:00","16:00"]],"fri":[["09:00","16:00"]]}'::jsonb,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden zijn de tijden voor voertuigafhaling (kantoor 08:00-17:00).',
  'https://autobid.de/en/frankfurt'
),
(
  'domeinen-rz-soesterberg', 'auction', 'Domeinen Roerende Zaken Soesterberg', 'Domeinen Roerende Zaken',
  'Zuiderweg 21', '3769 AB', 'Soesterberg', 'NL',
  'Europe/Amsterdam',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Bezoekadres; afhaaltijden staan niet op de contactpagina en moeten nog worden nagevraagd.',
  'https://english.domeinenrz.nl/contact'
),
(
  'domeinen-rz-bleiswijk', 'auction', 'Domeinen Roerende Zaken Bleiswijk', 'Domeinen Roerende Zaken',
  'Overbuurtseweg 13', '2665 CA', 'Bleiswijk', 'NL',
  'Europe/Amsterdam',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Bezoekadres; afhaaltijden staan niet op de contactpagina en moeten nog worden nagevraagd.',
  'https://english.domeinenrz.nl/contact'
),
(
  'domeinen-rz-hoogeveen', 'auction', 'Domeinen Roerende Zaken Hoogeveen', 'Domeinen Roerende Zaken',
  'Europaweg 23', '7903 TD', 'Hoogeveen', 'NL',
  'Europe/Amsterdam',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Bezoekadres; afhaaltijden staan niet op de contactpagina en moeten nog worden nagevraagd.',
  'https://english.domeinenrz.nl/contact'
),
(
  'mosolf-illingen', 'compound', 'MOSOLF Illingen', 'MOSOLF Logistics & Services GmbH',
  'Wilhelmstraße 115', '75428', 'Illingen', 'DE',
  'Europe/Berlin',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden en afhaalprocedure staan niet op de website; vooraf navragen.',
  'https://www.mosolf.com/en/location/75428-illingen/'
),
(
  'mosolf-duesseldorf', 'compound', 'MOSOLF Düsseldorf', 'MOSOLF Logistics & Services GmbH',
  'Weizenmühlenstraße 11-17', '40221', 'Düsseldorf', 'DE',
  'Europe/Berlin',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden en afhaalprocedure staan niet op de website; vooraf navragen.',
  'https://www.mosolf.com/en/location/40221-duesseldorf-hafen/'
),
(
  'mosolf-kippenheim', 'compound', 'MOSOLF Kippenheim', 'MOSOLF Logistics & Services GmbH',
  'Freimatte 25', '77971', 'Kippenheim', 'DE',
  'Europe/Berlin',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Openingstijden en afhaalprocedure staan niet op de website; vooraf navragen.',
  'https://www.mosolf.com/en/location/77971-kippenheim-mls/'
),
(
  'blg-autoterminal-cuxhaven', 'port_terminal', 'BLG AutoTerminal Cuxhaven', 'BLG Logistics',
  'Osterhöftstraße 1', '27472', 'Cuxhaven', 'DE',
  'Europe/Berlin',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Afhaaltijden voor vrachtwagens staan niet op de website; vooraf navragen.',
  'https://www.blg-logistics.com/en/sites-germany/cuxhaven'
),
(
  'blg-autoterminal-kelheim', 'compound', 'BLG AutoTerminal Kelheim', 'BLG Logistics',
  'Hafenstraße 33', '93342', 'Saal an der Donau', 'DE',
  'Europe/Berlin',
  NULL,
  NULL, NULL, NULL,
  false, NULL,
  'Afhaaltijden staan niet op de website; vooraf navragen.',
  'https://www.blg-logistics.com/en/sites-germany/kelheim'
),
(
  'wallenius-wilhelmsen-zeebrugge', 'port_terminal', 'Wallenius Wilhelmsen Terminal Zeebrugge', 'Wallenius Wilhelmsen',
  'Alfred Ronsestraat 100 (Kaai 530)', '8380', 'Zeebrugge', 'BE',
  'Europe/Brussels',
  '{"mon":[["06:00","21:00"]],"tue":[["06:00","21:00"]],"wed":[["06:00","21:00"]],"thu":[["06:00","21:00"]],"fri":[["06:00","21:00"]]}'::jsonb,
  NULL, NULL, NULL,
  false, NULL,
  'Terminaltijden; gesloten op Belgische feestdagen. Afhaalprocedure staat niet op de website.',
  'https://walleniuswilhelmsen.com/terminal/zeebrugge'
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

-- Controle: moet 21 of meer geven. 0 = seed niet (in dit project) gedraaid; dan geeft
-- GET /api/locations ook een lege lijst.
SELECT count(*) AS publieke_locaties FROM public.locations WHERE owner_id IS NULL AND is_active;

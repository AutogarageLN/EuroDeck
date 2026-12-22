# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** **Fase 4 compleet & live E2E getest op `main`** (Autobedrijf + Transporteur volledige keten geslaagd) → **Fase 5 Pilot-klaar**
- **Laatste update door:** Antigravity (Frontend Lead — E2E test + PWA/polish + handoff naar Claude Code)
- **Actieve branches:** `main` (Fase 1–4 + E2E fixes + PWA/CSV/demo-toggle)

---

## Backlog & Taakverdeling

### Fase 1: Fundering — Claude Code (`feat/backend-init`)
- [x] Next.js (App Router, TS, Tailwind) initialiseren + `zod` (v4), `vitest` (dev), `@supabase/ssr` (`^0.12`).
- [x] `supabase/migrations/0001_init.sql` + `0002_security_fixes.sql` + `0003_signature_upsert.sql` gecommit en toegepast op Supabase.
- [x] `src/types/database.ts` + `src/lib/supabase/*` + auth middleware (`src/middleware.ts`).
- [x] `src/lib/validation/*` + `GET /api/rdw` + `src/lib/storage.ts`.

### Fase 2 & UI Redesign: Matte Enterprise B2B SaaS UI — Antigravity
- [x] **Design Tokens (`src/app/globals.css`) & Thema-systeem (`ThemeProvider.tsx`)**: neutraal mat grafiet Donker (`#0F0F11` / `#161618` / `#1E1E22` / `#2A2A2F`) én helder Licht (`#F7F7F8` / `#FFFFFF` / `#F1F1F3` / `#E4E4E7`), lokaal opgeslagen in `localStorage` (`eurodeck-theme`), `8px`/`12px` radius, 1px haarlijnen, geen neon/gradients/glassmorphism.
- [x] **Brand SVG's & AppShell (`AppShell.tsx`)**: vernieuwde `public/brand/eurodeck-icon.svg`, `public/brand/eurodeck-logo.svg` + thema-adaptief `EuroDeckLogo.tsx`; smalle `220px` linker zijbalk (`Chauffeurs`, `Ritten`, `Documenten`, `Chauffeur-app`, onderaan `Profiel`, `Donker / Licht`-schakelaar en `Uitloggen`); compacte mobiele bottom-nav (≥48px).
- [x] **`/map` — Chauffeurs (Live Europa-kaart)**: edge-to-edge split-view (`350px` linker lijst-/filterpaneel + fullscreen kaart). **Gekozen kaartlibrary: `leaflet` + CartoDB Dark Matter (`dark_all`) / Positron (`light_all`)** — wisselt live mee met Donker/Licht zonder betaalde tile-keys. Matte pil-markers (`2 vrij`), rustige route-lijn bij selectie, vlak detailpaneel met visuele capaciteitsbalk (`Vrij / Bezet`) en `Rit aanbieden`, gekoppeld aan `get_live_drivers` RPC & Supabase Realtime op `driver_availability`.
- [x] **`/shipments` & `/shipments/new`**: strakke desktop-tabel met `tabular-nums` + mobiele kaarten en statustabs (`Alle`, `Open`, `Gematched`, `Geladen`, `Afgeleverd`); rustig éénkoloms formulier op `/shipments/new` met `GET /api/rdw` + DE/BE/FR import-fallback + geocoding.
- [x] **`/shipments/[id]` — Ritdossier**: vlakke statusbalk, acceptatie/biedingen, 6-foto raster (`capture="environment"` + client-side JPEG-compressie ≤ 1,5 MB), Vak 18/19, DPR-scherp wit `SignatureCanvas` met optionele GPS, slimme vrijgave-gate (`Bevestig als geladen` / `Bevestig als afgeleverd`), Afhaalmachtiging (NL/DE/EN) & CMR-documentacties.
- [x] **`/documents` — Documenten + Print-klare A4-preview**: filterbare lijst links + live witte A4-preview (`#FFFFFF`) rechts voor zowel de **24-vakken CMR-vrachtbrief** (incl. vaste MVP-disclaimer) als de **Afhaalmachtiging** met live `NL` / `DE` / `EN`-taalschakelaar en `Print A4` (`window.print()`).
- [x] **`/driver` — Chauffeur-app (Mobiel-first PWA)**: één kolom, ≥48px knoppen, `Beschikbaar op kaart`, `Huidige GPS-locatie`, `van → naar`, `Vrije plekken` stepper (`1–12`), `Max gewicht/plek`, `Lier aanwezig`, `12u`/`24u`/`48u`, `Bijwerken op kaart` en tab `Open ritten`.
- [x] **`/login` & `/profile`**: gecentreerde inlog-/registratiekaart (`Handelaar` / `Transporteur`, wachtwoord & e-maillink) en bedrijfsprofiel + standaardhandtekening (`signatures/defaults/{user_id}.png`).

### Fase 3 Backend — Claude Code (`feat/backend-phase3`, gemerged op `main`)
- [x] `POST /api/documents/authorization`, `POST /api/documents/cmr`, `POST /api/documents/cmr/sign`, `GET /api/documents/[id]/download`, `POST /api/shipments/[id]/email` (`pdf-lib` + Resend, 42/42 Vitest tests).
- [ ] *(Mens)* Live end-to-end test ingelogd tegen Supabase + Resend + Vercel deploy.

### Fase 4 Backend — Claude Code (`claude/project-thread-mwe6ok`)
Bron: TransConnect-analyse (stap 1 t/m 3). 59/59 Vitest, typecheck + lint groen.
- [x] **Stap 1 — RDW massa & afmetingen.** `GET /api/rdw` geeft nu extra: `mass_ready_kg`, `max_mass_kg`, `width_mm`, `height_mm`, `wheelbase_mm`, `vehicle_type`, `body_type`, `color` (onbekend = `null`). Migratie `0004_vehicle_dimensions.sql`: `shipments.width_mm`, `height_mm`, `pickup_reference` (vrijgavecode), `pickup_contact_email`.
- [x] **Stap 2 — Compounds/locaties.** Migratie `0005_locations.sql`: tabel `locations` (publieke catalogus `owner_id = NULL` + eigen privé-locaties), `shipments.pickup_location_id` / `dropoff_location_id`, RPC `search_locations(p_query, p_country, p_lat, p_lng, p_radius_m, p_type, p_limit)`. Seed: `supabase/seed/locations.sql` (handmatig draaien; alleen openbare bronnen, `source_url` verplicht).
- [x] **Stap 3 — Aviso + QR.** Migratie `0006_aviso_qr.sql`: `transport_documents.verification_token` / `revoked_at` / `verified_count` / `last_verified_at`, tabel `shipment_avisos` (append-only log), publieke RPC `verify_authorization(p_token)`. Afhaalmachtiging-PDF heeft nu een QR-code naar `/verify/<token>`.
- [x] *(Mens)* Migraties 0004, 0005, 0006 + `supabase/seed/locations.sql` gedraaid in Supabase (2026-12-21).
- [x] *(Antigravity)* UI voor onderstaande contracten (alle 4 Fase 4 UI-taken op `main`).

#### API-contract Fase 4 (alle fouten: `{ error, code }`)
- `GET /api/rdw?plate=` → `{ found: true, plate, make, model, kerb_weight_kg, mass_ready_kg, max_mass_kg, length_mm, width_mm, height_mm, wheelbase_mm, vehicle_type, body_type, color, fuel_type, first_registration }` of `{ found: false, plate }`.
- Ritformulier (`shipmentCreateSchema`, directe insert blijft werken): nieuwe optionele velden `width_mm` (1000–3000), `height_mm` (800–4000), `pickup_reference` (≤80), `pickup.contact_email` → kolom `pickup_contact_email`, en `pickup_location_id` / `dropoff_location_id` (uuid uit `/api/locations`).
- `GET /api/locations?q=&country=&lat=&lng=&radius_km=&type=&limit=` → `{ locations: LocationSearchResult[] }` (type in `src/types/database.ts`; `is_own`, `lat`/`lng` kunnen `null` zijn, `distance_m` alleen met lat/lng). `type` ∈ `compound|auction|port_terminal|dealer|workshop|other`.
- `POST /api/locations` body `LocationCreate` (`src/lib/validation/location.ts`: `name, address, city, country_code` verplicht; optioneel `lat/lng, timezone, opening_hours, aviso_hours, aviso_email, planning_url (https), pickup_code_required, pickup_code_hint, notes, operator, postal_code, location_type`) → `201 { location_id }`, `409 duplicate_location`.
  - `opening_hours`: `{ "mon": [["07:30","16:30"]], ..., "sat": [], "sun": [] }` (ontbrekende dag = onbekend, `[]` = dicht).
- `GET /api/shipments/[id]/aviso` → `{ suggested_recipients: string[], location: {...}|null, authorization: { document_id, doc_number, truck_plate, driver_full_name }|null, avisos: ShipmentAvisoRow[] }`.
- `POST /api/shipments/[id]/aviso` body `{ planned_pickup_at (ISO+tz), language?: nl|de|en, recipients?: string[1..5], truck_plate?, driver_full_name?, note?, force?: boolean }`
  → `201 { aviso_id, status: "sent", recipients, timing: { lead_hours, required_hours, too_late, open_state }, planning_url }`
  · `409 invalid_status` (rit niet `matched`) · `409 aviso_too_late` / `409 location_closed` (met `timing`; toon waarschuwing en bied "Toch versturen" → zelfde body met `force: true`) · `422 no_recipient` · `502 email_failed` · `503 email_not_configured`.
- `POST /api/documents/authorization` → nu ook `verification_url` in de 201-respons.
- `POST /api/documents/[id]/revoke` (geen body, alleen dealer, alleen machtigingen) → `{ document_id, revoked_at }` · `409 already_revoked`.
- `GET /api/verify/[token]` — **publiek, geen sessie** → `AuthorizationVerification`: `{ status: valid|expired|revoked|cancelled|already_collected|invalid|not_found, doc_number, reference_code, issued_at, valid_until, principal_company, carrier_company, driver_full_name, truck_plate, vehicle_make, vehicle_model, vehicle_plate, vehicle_vin_last6, pickup_company, pickup_city, pickup_country, verified_count }`. `400 invalid_token`.

#### Vervolgtaak Antigravity (Fase 4 UI)
1. **`/shipments/new`:** RDW-autofill uitbreiden met `width_mm`, `height_mm`, `mass_ready_kg`/`kerb_weight_kg`, `color`. Ophaaladres: zoekveld dat eerst `/api/locations?q=` toont (badge "Compound"/"Eigen"), bij keuze adresvelden + `pickup_location_id` vullen en openingstijden/aviso-termijn tonen; anders bestaande Mapbox-autocomplete. Velden `pickup_reference` en `pickup.contact_email` toevoegen. Optioneel "Bewaar als eigen locatie" → `POST /api/locations`.
2. **Na acceptatie** (`accept_fixed_shipment` / `accept_offer` gelukt) en op `/shipments/[id]` bij status `matched`: venster "Aviso versturen" voorgevuld met `GET /api/shipments/[id]/aviso` (ontvangers, chauffeur/kenteken uit machtiging), datum/tijd-keuze, 409-waarschuwing met "Toch versturen", historie uit `avisos`, link naar `planning_url` als die er is.
3. **Nieuwe publieke pagina `/verify/[token]`** (geen login, mobiel-first, groot statusblok groen/rood): haalt `GET /api/verify/[token]` op en toont status + chauffeur, vrachtwagenkenteken, voertuig, geldig tot. Teksten NL/DE/EN.
4. **`/documents`:** knop "Machtiging intrekken" (dealer) → `POST /api/documents/[id]/revoke`.
5. Type-noot: nieuwe kolommen staan als optioneel (`?:`) in `ShipmentRow` / `TransportDocumentRow` zodat bestaande demo-data compileert; vul ze gerust in.

---

### Fase 5: Pilot-klaar & Vervolgtaken (uit E2E praktijktest 21–22 dec)

#### Afgerond door Antigravity (Frontend — `main`)
- [x] **Volledige E2E-praktijktest** als Handelaar (`LN Cars B.V.`) én Transporteur (`LN Transport B.V.`) doorlopen op live Supabase: `/login` → `/driver` live pin → `/map` scroll/zoom → `/shipments/new` (RDW) → bod `€280` → accepteren (`Gematched`) → Aviso-check → Afhaalmachtiging + QR `/verify/[token]` (NL/DE/EN) → 6 ophaalfoto's + CMR Vak 18 + 2 laadhandtekeningen (`Geladen`) → 6 afleverfoto's + ontvangerhandtekening (`Afgeleverd`) → `/documents` A4-preview + `Machtiging intrekken` → ingetrokken QR-status.
- [x] **E2E UX-fixes:** vloeiend slepen/zoomen zonder snap-back op `/map`, zoomknoppen naar linksonder (geen overlap met `DriverSlideOver`), Mapbox-dropdown sluit direct bij keuze, geen demo-flash meer op `/documents` / `/shipments` / `/profile`, `PostgrestError`-afhandeling + amber verificatiemelding op `/shipments/[id]`, `Annuleren` verborgen voor niet-eigenaren, `/driver` → `Open ritten` laadt echte open ritten, los-handtekening synct automatisch naar `consignee` bij status `Geladen`, en EuroDeck draait op poort **`3040`** (poorten `3000` en `3030` vrij voor LN Trading apps).
- [x] **Mobiele PWA-ondersteuning:** `src/app/manifest.ts`, PNG app-iconen (`public/brand/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), Apple Web App metadata in `layout.tsx` en een inklapbare *"EuroDeck op beginscherm zetten"*-balk (`PwaInstallBanner.tsx`) op `/driver`.
- [x] **Kaart demo-toggle:** schakelaar *"Alleen echte transporteurs tonen"* (`localStorage: eurodeck-hide-demos`) in de filterbalk op `/map`.
- [x] **NL kentekenformattering + CMR Vak 12 + CSV-export:** `format-plate.ts` (RDW sidecodes 1–14, bijv. `T001BB` → `T-001-BB`), A4-preview Vak 12 valt terug op `L × B × H mm` van de rit, en knop **"Exporteer CSV"** (UTF-8 BOM `;`-gescheiden voor NL Excel) op `/shipments`.

#### Vervolgtaken voor Claude Code (Backend Lead)
1. **Admin-verificatie API voor transporteurs (Hoge prioriteit voor pilot):**
   - Nu moet `profiles.is_verified = true` handmatig in de Supabase SQL Editor gezet worden.
   - Bouw `GET /api/admin/transporters` en `POST /api/admin/transporters/[id]/verify` (`{ verified: boolean }`), beveiligd op server-side admin-check (bijv. env `ADMIN_EMAILS` of kolom `profiles.is_admin`) met `SUPABASE_SERVICE_ROLE_KEY`. Zodra het contract in `HANDOFF.md` staat, bouwt Antigravity er een 1-klik beheerscherm op `/admin` bovenop.
2. **E-mailnotificaties via Resend bij rit-events (Hoge prioriteit):**
   - Stuur nette NL-notificatiemail (non-blocking / graceful no-op als `RESEND_API_KEY` ontbreekt) bij: (a) nieuw bod op een rit (naar dealer), (b) bod geaccepteerd of vaste rit gematched (naar tegenpartij), (c) voertuig geladen/afgeleverd (naar dealer).
3. **Compound-catalogus (`public.locations`) controleren & uitbreiden:**
   - Tijdens de live E2E-test gaf `GET /api/locations?limit=10` (ook met `q=Bremerhaven` en `q=Weeze`) `HTTP 200 {"locations":[]}` terug. Controleer waarom `search_locations` 0 rijen gaf op de live DB (seed nog leeg of filter/RLS) en breid `supabase/seed/locations.sql` uit met extra openbare NL/DE/BE compounds/veilingen (met `source_url`).
4. **CMR-PDF Vak 12 afmetingen (`src/lib/pdf/cmr.ts` & `POST /api/documents/cmr`):**
   - Neem `length_mm`, `width_mm`, `height_mm` van `shipments` mee in `payload_json` Vak 12 en druk deze af in de gegenereerde CMR-PDF (nu stond Vak 12 op `—`).
5. **`handle_new_user()` trigger uitbreiden (`supabase/migrations/0007_...`):**
   - Kopieer ook `kvk_number` en `city` uit `NEW.raw_user_meta_data` (frontend stuurt ze sinds `6b01d57` al mee bij `signUp`) zodat ze niet verloren gaan wanneer Supabase *Confirm email* aan staat.
6. **Kleine QR/PDF-polish:**
   - `verification_url` in `POST /api/documents/authorization`: val bij afwezige/lokale `NEXT_PUBLIC_APP_URL` desgewenst terug op `request.nextUrl.origin`, zodat QR-links lokaal niet naar `:3000` wijzen als de app op `:3040` draait.
   - Optioneel `auth_id_note` teruggeven op `GET /api/verify/[token]` en NL-kentekens met streepjes formatteren op de gegenereerde PDF's.

---

## Besluiten & Verzoeken Log
*(Nieuwste bovenaan)*

- **[Claude Code — lokaal draaien, 21-12]** (niet gecommit op `main`):
  - **Aparte buildmap voor dev:** `next.config.ts` zet `distDir` op `.next-dev` voor `next dev` en houdt `.next` voor `next build`/`next start`. Oorzaak van `Cannot find module './181.js'` / witte schermen was een `next build` (voor `next start -p 3030`) in dezelfde map terwijl `next dev` op 3000 draaide. `.next-dev/` staat in `.gitignore`; Next voegde `.next-dev/types` toe aan `tsconfig.json`.
  - **Kaarttegels:** CARTO basemaps geven zonder API-sleutel alleen "API KEY REQUIRED"-tegels. `EuropeMapCanvas.tsx` gebruikt nu Mapbox `dark-v11`/`light-v11` raster-tegels als `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` gezet is (fallback CARTO).
  - **✓ Opgelost (door Claude Code op verzoek van Léon) — chauffeurslijst knipperde bij klik op kaart:** klik → `fitBounds`/`panTo` → `moveend` → nieuwe bounds → `fetchDrivers` → `setLoading(true)` verving de lijst door skeletons. In `src/app/map/page.tsx`: skeletons alleen bij de eerste load (`hasLoadedRef`), `onBoundsChange` gedebounced (300 ms, `handleBoundsChange`), Realtime-kanaal subscribet nu één keer via `fetchDriversRef`. Antigravity hoeft hier niets meer aan te doen.

- **[Antigravity — Fase 4 UI afgerond]** (`main`):
  - **`/shipments/new` + `AddressAutocomplete.tsx`:** RDW-autofill uitgebreid met `width_mm`, `height_mm`, `mass_ready_kg`/`kerb_weight_kg`, `color` (+ weergave voertuigsoort/inrichting/brandstof). Ophaaladres zoekt eerst in `GET /api/locations?q=` met badges `"Compound"` / `"Eigen"`, toont openingstijden, aanmeldtermijn (`aviso_hours`), `pickup_code_hint` en `planning_url`, vult `pickup_location_id` & `pickup_contact_email`, voegt `pickup_reference` (vrijgavecode) toe, en biedt *"Bewaar als eigen locatie"* (`POST /api/locations`).
  - **`/shipments/[id]` + `AvisoPanel.tsx`:** Aviso-sectie bij `status === "matched"` (en opent automatisch direct na `accept_fixed_shipment` / `accept_offer`), voorgevuld via `GET /api/shipments/[id]/aviso`, met `409 aviso_too_late` / `location_closed` waarschuwing + *"Toch versturen"* (`force: true`), historie uit `avisos` en externe `planning_url`-link. Toont nu ook `width_mm`/`height_mm`/`pickup_reference` en QR-verificatielinks.
  - **Publieke poortpagina `/verify/[token]`:** geen login nodig, mobiel-first, groot groen/amber/rood statusblok via `GET /api/verify/[token]`, alle machtigingsgegevens (chauffeur, kenteken, voertuig, VIN laatste 6, opdrachtgever/vervoerder, geldig tot, aantal controles) in **NL / DE / EN** + Donker/Licht-schakelaar.
  - **`/documents` + `DocumentA4Preview.tsx`:** knop *"Machtiging intrekken"* (dealer, met 2-staps bevestiging) → `POST /api/documents/[id]/revoke`, `"Ingetrokken"` statusbadge in de lijst en `INGETROKKEN / REVOKED`-banner op de witte A4-preview + QR-check link.
  - **Getest:** `npm run typecheck` (0 errors), `npm run lint` (0 warnings), `npm test` (59/59 groen), `npm run build` (22 routes + middleware).

- **[Claude Code — Fase 4 backend]** (`claude/project-thread-mwe6ok`):
  - **Locatiecatalogus** wordt zelf opgebouwd uit openbare bronnen (website van de locatie zelf, `source_url` verplicht); niets overgenomen van TransConnect. Seed bevat nu 2 locaties met bron (BLG AutoTerminal Bremerhaven, ATC Pick-up Weeze), coördinaten nog `NULL` en `verified_at` leeg tot iemand ze heeft gecheckt.
  - **Aviso** gaat vanuit EuroDeck (Resend), `reply_to` = e-mail van de verzender, geen bijlage; elke poging wordt gelogd in `shipment_avisos`.
  - **QR-verificatie** via geheim 256-bit token; `verify_authorization` is `SECURITY DEFINER` en geeft alleen gegevens die al op de machtiging staan (geen e-mail/telefoon/KvK/handtekeningen). Elke scan verhoogt `verified_count`.
  - Nieuwe dependency: `qrcode` (+ `@types/qrcode`), QR wordt als vector in pdf-lib getekend.
  - Env: `NEXT_PUBLIC_APP_URL` moet in productie de echte domeinnaam zijn, anders wijst de QR-code naar localhost.

- **[Antigravity — Matte Enterprise UI Redesign]** (`main`):
  - **Kaartlibrary:** gekozen voor **`leaflet` + CartoDB Dark Matter / Positron** op `/map` (geen betaalde Mapbox-tiles nodig; wisselt direct tussen donkere en lichte cartografie op basis van `ThemeProvider`). `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` blijft optioneel gebruikt voor adres-autocomplete (`AddressAutocomplete.tsx`) en reverse geocoding (`europe-cities.ts`) met directe Europese steden-fallback.
  - **Geen backend-wijzigingen:** `supabase/**`, `src/app/api/**`, `src/lib/**` en `src/types/**` zijn volledig ongemoeid gebleven.
  - **Getest:** `npm run typecheck` (0 errors), `npm run lint` (0 warnings), `npm test` (42/42 groen), `npm run build` (18 routes + middleware). Browsertest bevestigde auth-middleware op live `.env.local` (redirect naar `/login?next=...`) en het nieuwe Matte Enterprise design op `1440px` en `390px`.
  - **Open verzoeken aan Backend-agent:** geen blokkades; alle bestaande API-routes en RPC's sluiten 1-op-1 aan.

- **[Open verzoek -> Mens (Live Launch Checklist)]**:
  1. Log in op `http://localhost:3030/login` met je Supabase-account om alle schermen (`/map`, `/shipments`, `/documents`, `/driver`, `/profile`) in zowel Donker als Licht thema door te klikken.
  2. Verifieer testtransporteur in Supabase SQL Editor: `update profiles set is_verified = true where email = '...';`
  3. Controleer `.nl` / `.eu` domein en verifieer `RESEND_FROM_EMAIL` domein in Resend.

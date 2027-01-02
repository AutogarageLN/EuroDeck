# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** **Fase 6 (Livegang) — taken 0 t/m 5, 7 t/m 28, 30 t/m 33 en 40 t/m 43 afgerond** (taken 30–33 & 40–43 op branch `feat/ui-adresboek-modellen`; taak 44 op `feat/ui-homepage`; taak 6 kan gebouwd worden, de teksten staan in `docs/`)
- **Laatste update door:** Antigravity (Frontend Lead — Taken 30–33 adresboek/vrije adresinvoer/ritdatums + Taken 40–43 modellenlijst & kentekencheck)
- **Actieve branches:** `main`, `feat/ui-homepage`, `feat/ui-adresboek-modellen`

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
- [x] **Volledige E2E-praktijktest** als Handelaar én Transporteur (twee testaccounts) doorlopen op live Supabase: `/login` → `/driver` live pin → `/map` scroll/zoom → `/shipments/new` (RDW) → bod `€280` → accepteren (`Gematched`) → Aviso-check → Afhaalmachtiging + QR `/verify/[token]` (NL/DE/EN) → 6 ophaalfoto's + CMR Vak 18 + 2 laadhandtekeningen (`Geladen`) → 6 afleverfoto's + ontvangerhandtekening (`Afgeleverd`) → `/documents` A4-preview + `Machtiging intrekken` → ingetrokken QR-status.
- [x] **E2E UX-fixes:** vloeiend slepen/zoomen zonder snap-back op `/map`, zoomknoppen naar linksonder (geen overlap met `DriverSlideOver`), Mapbox-dropdown sluit direct bij keuze, geen demo-flash meer op `/documents` / `/shipments` / `/profile`, `PostgrestError`-afhandeling + amber verificatiemelding op `/shipments/[id]`, `Annuleren` verborgen voor niet-eigenaren, `/driver` → `Open ritten` laadt echte open ritten, los-handtekening synct automatisch naar `consignee` bij status `Geladen`, en EuroDeck draait op poort **`3040`** (poorten `3000` en `3030` vrij voor andere apps).
- [x] **Mobiele PWA-ondersteuning:** `src/app/manifest.ts`, PNG app-iconen (`public/brand/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), Apple Web App metadata in `layout.tsx` en een inklapbare *"EuroDeck op beginscherm zetten"*-balk (`PwaInstallBanner.tsx`) op `/driver`.
- [x] **Kaart demo-toggle:** schakelaar *"Alleen echte transporteurs tonen"* (`localStorage: eurodeck-hide-demos`) in de filterbalk op `/map`.
- [x] **NL kentekenformattering + CMR Vak 12 + CSV-export:** `format-plate.ts` (RDW sidecodes 1–14, bijv. `T001BB` → `T-001-BB`), A4-preview Vak 12 valt terug op `L × B × H mm` van de rit, en knop **"Exporteer CSV"** (UTF-8 BOM `;`-gescheiden voor NL Excel) op `/shipments`.

#### Afgerond door Claude Code (Backend — `main`)
73/73 Vitest, typecheck + lint groen. Migraties 0001–0007 en de seed zijn lokaal getest op PostgreSQL 16 + PostGIS; **niet** tegen de live Supabase, Resend of een echte admin-sessie.
- [x] **1. Admin-verificatie API** (`ADMIN_EMAILS`, zie contract).
- [x] **2. Notificatiemails** via `POST /api/shipments/[id]/notify`. **Er gaat pas mail uit als de UI deze route aanroept** (bod/accepteren/status lopen direct van browser naar Supabase, dus de server ziet ze anders niet).
- [x] **3. Locatiecatalogus.** `search_locations`, RLS en grants werken: dezelfde migraties + seed geven lokaal wél resultaten, ook voor `Bremerhaven` en `Weeze`. Meest waarschijnlijke oorzaak is dus dat de seed niet in het live project staat (vanuit de sandbox niet te controleren). Seed uitgebreid van 2 naar 21 locaties met `source_url`; onderaan staat nu een controle-query (moet ≥ 21 geven).
- [x] **4. CMR Vak 12:** bijv. `L 4250 × B 1790 × H 1480 mm` in `payload_json.boxes[11].text` en op de PDF, plus `payload_json.shipment.length_mm/width_mm/height_mm`. Onbekende maten worden weggelaten, alles onbekend = `—`. Vaklabel is nu "Afmetingen / volume". Bestaande CMR's blijven ongewijzigd (immutable).
- [x] **5. Migratie `0007_signup_fields_notifications.sql`:** `handle_new_user()` neemt `kvk_number` en `city` over; tabel `shipment_notifications` (dedup, alleen service role); `verify_authorization` geeft `auth_id_note` terug.
- [x] **6. Polish:** een lokale of ontbrekende `NEXT_PUBLIC_APP_URL` valt terug op de origin van het request; NL-kentekens met streepjes op CMR en machtiging (vrachtwagen alleen als de vervoerder NL is), via `formatLicensePlate` uit `src/components/lib/format-plate.ts` (graag signatuur stabiel houden); `/admin` vereist een sessie in de middleware.

#### API-contract Fase 5 (fouten: `{ error, code }`; 401 zonder sessie is `{ error: "unauthorized" }`)
- `/api/admin/transporters` is vervallen (30-12). Gebruik `/api/admin/companies`, zie *Bedrijfscontrole bij aanmelden*.
- Admin = bevestigd e-mailadres uit Supabase Auth staat in env `ADMIN_EMAILS` (komma-gescheiden, hoofdletterongevoelig). Leeg = niemand. Zet er alleen adressen in van accounts die al bestaan.
- `POST /api/shipments/[id]/notify` body `{ "event": "offer_created", "offer_id": uuid }` of `{ "event": "matched" | "loaded" | "delivered" }`
  → `200 { status: "sent" }` · `200 { status: "skipped", reason: "email_not_configured" | "no_recipient" | "already_sent" }` · `200 { status: "failed" }` (gelogd op de server, opnieuw aanroepen mag)
  · `400 invalid_request | invalid_json` · `401` · `403 not_found_or_forbidden` · `409 invalid_status` (het event klopt niet met de huidige status).
  Ontvanger bepaalt de server: `offer_created`/`loaded`/`delivered` → dealer; `matched` → transporteur bij `pricing_mode = "bid"`, dealer bij `"fixed"`. Elk event wordt één keer gemaild. Vereist migratie 0007 (anders `failed`).
- `GET /api/verify/[token]` → extra veld `auth_id_note: string|null` (ontbreekt zolang 0007 niet gedraaid is).

#### Nog te doen door mens (Léon)
1. [x] `supabase/migrations/0007_signup_fields_notifications.sql` draaien in de Supabase SQL Editor.
2. [x] `supabase/seed/locations.sql` opnieuw draaien; de laatste regel moet `21` of meer tonen.
3. [ ] `ADMIN_EMAILS` zetten in `.env.local` en Vercel, en lokaal `NEXT_PUBLIC_APP_URL=http://localhost:3040`.
4. [ ] Locaties steekproefsgewijs bevestigen: de OPENLANE-lijst is ongedateerd, en bij Domeinen, MOSOLF en BLG Cuxhaven/Kelheim ontbreken afhaaltijden. Alle `verified_at` en coördinaten staan nog op `NULL`.

#### Vervolgtaak Antigravity (Fase 5 UI)
- [x] **1. `/admin`:** lijst uit `GET /api/admin/transporters` met filter `pending`/`verified`/`all` en 1-klik (de)verifiëren. Bij `403 admin_only` een "Geen toegang"-scherm; menulink (`Beheer`) in `AppShell.tsx` verschijnt alleen als `GET /api/admin/transporters?limit=1` `200` geeft.
- [x] **2. Notificaties aangesloten** (`notifyShipmentEvent` met `keepalive: true`, fire-and-forget, niet in demo-modus): na bod-insert `offer_created` (`offer_id`), na `accept_fixed_shipment` (`/shipments/[id]` én `/driver`) en `accept_offer` → `matched`, en na `transition_shipment_status` → `loaded` / `delivered`.
- [x] **3. `/verify/[token]`:** toont `auth_id_note` als die gevuld is (`"ID-controle"` / `"Ausweisprüfung"` / `"ID verification"`).

### Fase 6: Livegang

#### Backend — Claude Code (`claude/project-thread-pgx0iq`)
Lokaal getest op PostgreSQL 16 + PostGIS, **niet** op de live Supabase. Typecheck, lint en 78/78 Vitest groen.
- [x] **Migratie `0008_pre_launch_security.sql`** (werkt met de huidige UI):
  - Volledige open ritten zijn alleen nog leesbaar voor geverifieerde transporteurs (tussenstap).
  - RPC `get_open_shipments(p_shipment_id uuid = null, p_limit int = 100)` → `OpenShipment[]` (`src/types/database.ts`): open ritten zonder adres, contact, VIN, kenteken, vrijgavecode, instructies en dealer. Alleen voor **geverifieerde** transporteurs; dealers en niet-geverifieerde transporteurs krijgen `[]`.
  - `find_shipments_along_route`: zelfde signatuur, alleen nog voor geverifieerde transporteurs. `pickup_lat/lng` op 0,1 graad en `distance_m` op 5 km afgerond, straal omhoog afgerond op 5 km.
  - Een geplaatst bod is niet meer te wijzigen, alleen in te trekken (`status = 'withdrawn'`). Andere prijs = intrekken + nieuw bod.
  - RPC `replace_shipment_photo(p_photo_id, p_storage_path, p_note?, p_lat?, p_lng?)` → `ShipmentPhotoRow`.
- [x] **Migratie `0009_restrict_open_shipments.sql`**: ook geverifieerde transporteurs lezen een open rit alleen nog via `get_open_shipments`. **Pas draaien nadat taak 1 hieronder live staat**, anders zien transporteurs geen open ritten. 0008 daarna niet los opnieuw draaien.
- [x] `POST /api/shipments/[id]/notify` (`offer_created`) blijft werken na 0009. Contract ongewijzigd.
- [x] `supabase/maintenance/remove_demo_drivers.sql`: optioneel, verwijdert alleen de 12 demochauffeurs uit 0001. Beslissing van Léon.

#### Eis van Léon (30-12): autobedrijven zien elkaars auto's niet
Een autobedrijf mag nergens zien waar andere autobedrijven auto's hebben staan: geen adres, plaats, regio, kaartpunt of aantal.
- [x] Backend nagelopen: `shipments`, biedingen, foto's, documenten, aviso's, profielen en storage zijn per rit of eigenaar afgeschermd; `search_locations` geeft alleen de openbare catalogus + eigen locaties; realtime bevat in de migraties alleen `driver_availability`. `find_shipments_along_route` lekte wel naar autobedrijven: dicht in 0008. De avisoroute gebruikt een privé-locatie alleen nog als die van de dealer van de rit is.
- Vóór de match ziet een geverifieerde transporteur: merk, model, kleur, maten, gewicht, prijs, tijdvak, en ophaal- en afleverplaats + land. Vanuit de routezoeker ook een punt op 0,1 graad (ongeveer 10 km). Niet: adres, contact, VIN, kenteken, vrijgavecode. De bedrijfsnaam van het autobedrijf is sinds `0010` wel zichtbaar (besluit Léon). **Geldt pas volledig na 0009.**
- `supabase/maintenance/check_access.sql` (alleen lezen) laat zien of er in de live database tabellen, functies of realtime buiten de migraties om open staan, bijvoorbeeld uit het demoscenario.

#### Besluit van Léon (30-12): digitale CMR later, volmacht uploaden nu
- [x] **Schakelaar `digital_cmr_enabled()`** (RPC, geen argumenten → `boolean`, in 0008, staat op `false`). Uit: `transition_shipment_status` vraagt geen CMR-handtekeningen meer; **6 foto's per fase blijven verplicht**. De CMR-code en bestaande CMR's blijven staan en zijn te downloaden.
- [x] `POST /api/documents/cmr` en `/cmr/sign` → `409 cmr_coming_soon` zolang de schakelaar uit staat (ook als 0008 nog niet gedraaid is).
- [x] **`POST /api/documents/authorization/upload`** (`multipart/form-data`, alleen de dealer, alleen status `matched`): `file` (alleen PDF, max 4 MB), `shipment_id`, `no_id_copy="true"`, optioneel `language`, `truck_plate`, `driver_full_name`.
  → `201 { document_id, doc_number, signed_url }` · `400 invalid_request | invalid_pdf` · `401` · `403 dealer_only | not_found_or_forbidden` · `409 invalid_status` · `413 file_too_large`. Vereist 0008.
  - Rij in `transport_documents` met `doc_type = "authorization"`, `source = "uploaded"`, `original_filename`. Alleen de dealer en de gekoppelde transporteur kunnen erbij. Download, e-mail en intrekken werken via de bestaande routes. Geen QR-verificatie.

#### Taken Antigravity (in deze volgorde)
- [x] **0. Kaartlaag "Autobedrijven tonen" (lokaal demoscenario) verwijderd.** Volledig verwijderd uit `src/app/map/page.tsx`, `EuropeMapCanvas.tsx`, `demo-data.ts` en `demo-scenario.ts` (was uitsluitend een lokaal bestand; er bestaat geen Supabase-tabel, view of RPC voor).
- [x] **0a. Digitale CMR = "Binnenkort".** `rpc("digital_cmr_enabled")` opgehaald op `/shipments/[id]` en `/documents`: bij `false` of fout tonen alle CMR-ingangen `"Binnenkort"` en bij klik `"Digitale CMR komt in een latere update. Gebruik voor deze rit een papieren CMR."` zonder API-aanroep; `canConfirmLoaded` / `canConfirmDelivered` vereisen alleen status + 6 foto's; teksten aangepast in `/login`, `layout.tsx`, `manifest.ts` en `/profile`. Bestaande CMR-code en bestaande CMR's blijven intact bij `true`.
- [x] **0b. Volmacht uploaden (PDF)** op `/shipments/[id]` voor de dealer bij `matched` naast *"Afhaalmachtiging maken"* (`POST /api/documents/authorization/upload`, alleen PDF ≤ 4 MB, verplicht vinkje *"Dit bestand bevat geen kopie van een identiteitsbewijs of BSN"* → `no_id_copy=true`). Bij `source === "uploaded"` tonen `/shipments/[id]` en `/documents` de `original_filename` zonder A4-preview en zonder QR-link, met directe PDF-weergave/download via `/api/documents/[id]/download` voor dealer én transporteur.
- [x] **1. Open ritten via `rpc("get_open_shipments")` (0009 gedeblokkeerd!).** Aangesloten op `/driver` (fallback), `/shipments` (eigen ritten + RPC ontdubbeld op `id`) en `/shipments/[id]` (fallback op `p_shipment_id` met plaats/land + *"Volledige gegevens na de match"*, herlaadt volledig na `accept_fixed_shipment`). Niet-geverifieerde transporteurs zien *"Uw account wordt gecontroleerd. Daarna ziet u open ritten."*
- [x] **2. Geen demodata als Supabase is ingesteld.** Alle `DEMO_*`-terugvallen beperkt tot `isSupabaseConfigured() === false`: `/map` start leeg en toont `"Geen chauffeurs in dit gebied"` bij 0 resultaten + foutmelding bij fout; `/shipments`, `/shipments/[id]`, `/documents`, `/driver` en `/profile` tonen nette foutmeldingen (`"Rit niet gevonden"` op onbekende rit); `/shipments/new` stuurt zonder sessie direct naar `/login?next=/shipments/new`.
- [x] **3. `/admin`** (`src/app/admin/page.tsx` + conditionele menulink in `AppShell.tsx`) en **4. notificaties** (`src/components/lib/notify-shipment.ts`) + `auth_id_note` op `/verify/[token]`.
- [x] **5. Foto vervangen (`replace_shipment_photo`)** in `SixPhotoChecklist.tsx`: knop `"Opnieuw maken"` bij gevulde verplichte slots (uploadt eerst naar nieuw `photoPath(...)`, roept daarna `replace_shipment_photo` aan); verborgen zodra de status verder is of een CMR-handtekening voor die fase is gezet; fouttekst `locked` → `"Foto staat vast: de CMR is al ondertekend."`.
- [ ] **6. Privacyverklaring en voorwaarden** (Antigravity, branch `feat/ui-juridisch`; teksten staan klaar sinds 02-01): pagina's `/voorwaarden` en `/privacy`.
  - **Tekst:** neem `docs/VOORWAARDEN.md` en `docs/PRIVACY.md` letterlijk over, met dezelfde nummering. Wijzig geen woorden. Zie je een fout, meld die hier.
  - **Datum:** `[datum van publicatie]` staat in beide teksten één keer. Zet die als één constante in de code en vul op de dag van livegang de echte datum in. De pagina's gaan niet live met de lege plek erin.
  - **Openbaar:** beide pagina's werken zonder inloggen. Zet ze dus niet in `PROTECTED_PAGE_PREFIXES`. Toon ze zonder app-menu, net als `/login` (`AppShell.tsx`), met een link terug naar `/`.
  - **Leesbaar:** één `h1`, artikelen als `h2` met een anker (`#artikel-5`), tabellen schuiven op een telefoon binnen hun eigen kader. De tekst staat in de HTML en werkt zonder JavaScript.
  - **Bewaren:** knop `"Afdrukken of opslaan als pdf"` (`window.print()`) en een printstijl met zwarte tekst op wit, zonder menu en knoppen.
  - **Links** op `/login` en onder beide aanmeldformulieren. De links op de homepage staan al in PR 19. De bedrijfsgegevens staan in `src/lib/company.ts` (`COMPANY`); maak geen tweede bestand.
  - **Akkoord bij aanmelden** (`RoleSignupForm.tsx`): verplicht vinkje, standaard uit: `"Ik ga namens mijn bedrijf akkoord met de algemene voorwaarden."`, met een link die in een nieuw tabblad opent. Daaronder, zonder vinkje: `"In de privacyverklaring lees je hoe wij met gegevens omgaan."` Geef bij `signUp` in `options.data` ook `terms_version: "1"` mee, naast `signupMetadata(...)`. Dan is later te zien welke versie is geaccepteerd; het tijdstip is de aanmaakdatum van het account.
  - **Klaar als:** beide pagina's kloppen op 1440 px en 390 px, in donker en licht, met en zonder sessie, en typecheck, lint, tests en build slagen.
  - **Nog nodig vóór livegang, niet voor het bouwen:** EuroDeck als handelsnaam van LN Capital B.V. ingeschreven bij de KVK (Léon). Automatisch verwijderen van ritten, locaties en bedrijfsbewijs staat al live (`0015`).
- [x] **7. Lokale kaartwijzigingen** (`.gitignore`, `next.config.ts`, `tsconfig.json`, `mapReady` in `EuropeMapCanvas.tsx`, rolling `BASE_EPOCH` in `demo-data.ts`) gecommit zonder het demoscenario (`d0dae06`).

**Extra punten uit de controle van taak 0–1 (Claude, 30-12).** De nummering hierboven blijft gelijk. Afgerond op `feat/ui-fase6-deel2`:
- [x] **8. `/shipments/[id]`:** `authTruckPlate` begint nu leeg (`""`) met placeholder `"V-123-AB"`, zodat nooit een verzonnen kenteken op een echte volmacht komt.
- [x] **9. `/driver`:** `routeShipments` begint met `[]` wanneer `isSupabaseConfigured()` `true` is (geen korte flash van nepritten meer).
- [x] **10. `/documents`:** iframe bij geüploade volmachten (`source === "uploaded"`) verwijderd; toont nu een strakke kaart met bestandsnaam + knop **"PDF openen"** via `/api/documents/[id]/download`.
- [x] **11. `/verify/[token]`:** toont `auth_id_note` als die gevuld is (`"ID-controle"` / `"Ausweisprüfung"` / `"ID verification"`).

**Werkwijze Antigravity:** werk op `feat/ui-fase6-deel2` en push niet direct naar `main`. Meld in dit bestand wat af is. Claude controleert de branch vóór de merge. Nieuwe opdrachten van Claude staan voortaan in dit bestand, dus haal bij de start de laatste versie op.

#### Wachtwoord wijzigen en herstellen (Claude, 30-12)
Backend is klaar:
- `GET /api/auth/callback` verwerkt nu ook `?token_hash=...&type=recovery` en komt dan altijd uit op `/reset-password`. Een mislukte herstellink geeft `/login?error=reset_link`.
- `/reset-password` vereist een sessie (middleware).
- Uit `@/lib/validation`: `RESET_PASSWORD_PATH`, `PASSWORD_MIN_LENGTH` (10), `newPasswordSchema`, `changePasswordSchema` (`{ password, confirm }`), `passwordErrorMessage(error.code)`.

Taken Antigravity (op verzoek van Léon uitgevoerd op `feat/ui-fase6-deel2` na merge met `main`):
- [x] **12. `/login`: "Wachtwoord vergeten?"** onder het wachtwoordveld (alleen bij inloggen met wachtwoord). Roept `resetPasswordForEmail(email, { redirectTo: origin + "/api/auth/callback?next=/reset-password" })` aan, toont altijd dezelfde neutrale tekst (*"Als dit adres bij ons bekend is, ontvang je een e-mail. Open de link in deze browser."*), bij `over_email_send_rate_limit` *"Te veel aanvragen, probeer het later opnieuw."*, en bij `?error=reset_link` *"Deze herstellink is ongeldig of verlopen. Vraag een nieuwe aan."*
- [x] **13. Nieuwe pagina `/reset-password`** (`src/app/reset-password/page.tsx`, standalone in `AppShell.tsx`): gedeeld `ChangePasswordForm`-component met twee velden (`autoComplete="new-password"`), `changePasswordSchema`, `supabase.auth.updateUser({ password })`, `passwordErrorMessage(error.code)`, `supabase.auth.signOut({ scope: "others" })`, melding `"Wachtwoord gewijzigd"` en knop `"Naar EuroDeck"`.
- [x] **14. `/profile`: blok "Wachtwoord wijzigen"** met hetzelfde gedeelde `ChangePasswordForm`-component (zonder veld voor huidig wachtwoord).
- [x] **15. `/login`, account aanmaken:** valideert met `newPasswordSchema` en `minLength={PASSWORD_MIN_LENGTH}` (`10`), en `minLength` verwijderd bij gewoon inloggen zodat bestaande kortere wachtwoorden blijven werken.

#### Controle van `feat/ui-fase6-deel2` (Claude, 30-12)
Taken 2 t/m 5 en 8 t/m 15 gecontroleerd en akkoord. Vervolgpunten afgerond op nieuwe branch `feat/ui-fase6-deel3` vanaf `main`:
- [x] **16. `/driver`, beschikbaarheid:** begint zonder verzonnen gegevens zodra `isSupabaseConfigured()` `true` is (leeg vertrekpunt, geen bestemming, geen lier, leeg kenteken, `1` plek / `single_deck`). Opslaan is geblokkeerd tot een vertrekpunt is gekozen via GPS of de stedenlijst; bestaande opgeslagen beschikbaarheid laadt netjes terug.
- [x] **17. `/driver`, open ritten:** terugval op `get_open_shipments` gebruikt nu `distance_m: null` en verbergt de afstand (geen misleidende `"0.0 km"` meer).
- [x] **18. `/shipments/new`:** begint met een lege prijs (`""`) en lege ophaal- en afleverplaats (`city: ""`, `lat/lng: null`, tenzij `?from`/`?to` meegegeven is vanaf `/map`). Bij verzenden worden coördinaten automatisch aangevuld via plaats/Mapbox of volgt een nette foutmelding.

#### Controle van `feat/ui-fase6-deel3` (Claude, 30-12)
Taken 16 t/m 18 gecontroleerd en akkoord. Nog te doen, op een nieuwe branch vanaf `main`:
- [x] **19. `AddressAutocomplete`:** handmatige wijziging van straat, postcode, plaats of land wist nu direct `lat`, `lng`, `location_id` en eventuele gekoppelde cataloguslocatie (`selectedLoc`), zodat `/shipments/new` bij verzenden de juiste coördinaten opnieuw opzoekt. Ook `applyCatalogLocation` valt niet langer terug op `value.lat`/`value.lng` wanneer een locatie geen eigen coördinaten heeft, en `applyMapboxFeature`/`applyCityPreset` koppelen een eventueel eerder gekozen cataloguslocatie los (`location_id: null`). *(Afgerond op `feat/ui-fase6-deel4`, meegenomen in `feat/ui-rollen`.)*
- [x] **20. `src/components/lib/demo-data.ts`:** bedrijfsnaam in `DEMO_PROFILE` en `DEMO_SHIPMENTS` vervangen door `Voorbeeld Automotive B.V.`, contactpersoon (2×) door `Sam de Vries` en `D-LN-330` (in `DEMO_SHIPMENTS` en `DEMO_DOCUMENTS`) door `D-ED-330`. *(Besluit Léon 30-12: eigen handelsbedrijven en persoonsnamen komen nergens voor; het bedrijf achter EuroDeck is LN Capital B.V. en het domein wordt `eurodeck.nl`.)*

#### Autobedrijven en transporteurs gescheiden (Claude, 30-12)
Besluiten Léon: aparte aanmeldroute per rol, geen opties van de andere rol, en een geverifieerde transporteur ziet autobedrijven met open ritten **met bedrijfsnaam** op de kaart. Autobedrijven zien elkaar nooit.

Backend is klaar (SQL lokaal getest op PostgreSQL 16 + PostGIS, niet op de live Supabase):
- **Migratie `0010_open_dealer_map.sql`:** RPC `get_open_dealers()` (geen argumenten) → `OpenDealer[]` (`src/types/database.ts`): `pin_id, company_name|null, pickup_city, pickup_country, pickup_lat, pickup_lng, open_count, shipment_ids[], latest_created_at`. Eén rij per autobedrijf per ophaalplaats, punt afgerond op 0,1 graad. Autobedrijven en niet-geverifieerde transporteurs krijgen `[]`. `shipment_ids` zijn dezelfde ID's als in `get_open_shipments()`.
- **`src/lib/roles.ts`:** `SIGNUP_PATHS`, `ROLE_LABELS`, `ROLE_HOME`, `canOpenPage(role, pathname)`, `requiredRoleForPage(pathname)` en `SUBSCRIPTION_PRICES` per rol (nog geen betaling).
  - **Prijzen (besluit Léon 30-12), excl. btw, geen commissie:** autobedrijf € 99 per maand of € 1.068 per jaar (€ 89 per maand); transporteur € 39 per maand of € 420 per jaar (€ 35 per maand). Velden: `monthly_eur` en `yearly_eur` (vervangen `regular_eur`/`current_eur`). `SUBSCRIPTION_TRIAL_DAYS` = 30 dagen gratis, voor beide rollen.
  - **Voor Antigravity:** haal bedragen altijd uit deze constanten en zet er "excl. btw" bij. De app kan nog niet afrekenen en houdt de proefperiode nog niet bij. De homepage met prijzen is taak 44.
- **Middleware:** `/driver` is alleen voor transporteurs, `/shipments/new` alleen voor autobedrijven. De andere rol gaat naar de eigen startpagina.
- **`@/lib/validation`:** `signupSchema` en `signupMetadata(input)` (voor `options.data` van `signUp`). KvK/btw is verplicht (zie taak 25 voor de uitbreiding).

Taken Antigravity (afgerond op `feat/ui-rollen`, inclusief taak 19 uit `feat/ui-fase6-deel4`):
- [x] **21. Aanmeldpagina's `/aanmelden/autobedrijf` en `/aanmelden/transporteur`** (`src/app/aanmelden/autobedrijf/page.tsx`, `src/app/aanmelden/transporteur/page.tsx`, gedeelde `RoleSignupForm.tsx`, standalone in `AppShell.tsx`): eigen titel/uitleg zonder rolkeuze, gevalideerd met `signupSchema`, stuurt `signupMetadata(...)` mee en gaat na afloop naar `ROLE_HOME[role]`. Transporteur toont verificatiemelding; onderaan link naar de andere route. Ruime sectie-indeling (`max-w-[480px]`) zodat een apart KvK-/btw-veld en bedrijfsbewijs-upload direct passen.
- [x] **22. `/login` alleen nog inloggen:** tab `Registreren` en rolkeuze verwijderd; twee links `"Aanmelden als autobedrijf"` en `"Aanmelden als transporteur"` (`SIGNUP_PATHS`). E-maillink (`signInWithOtp`) gebruikt `shouldCreateUser: false` en toont bij zowel bekende als onbekende adressen dezelfde neutrale melding.
- [x] **23. Menu en knoppen per rol** (`profiles.role`; niets rolgebonden getoond zolang de rol laadt): `AppShell.tsx` toont voor autobedrijven `Transporteurs` (`/map`), `Ritten`, `Documenten` en voor transporteurs `Kaart` (`/map`), `Ritten`, `Documenten`, `Chauffeur-app`. `Nieuwe rit` (2× op `/shipments`) en `Rit aanbieden` (`DriverSlideOver.tsx`, default `showOfferButton = false`) alleen voor autobedrijven. Overal `ROLE_LABELS` gebruikt (`Autobedrijf` / `Transporteur`).
- [x] **24. `/map` per rol:** autobedrijf laadt alleen transporteurs (`get_live_drivers`, roept `get_open_dealers` nooit aan). Geverifieerde transporteur laadt standaard `get_open_dealers()` + `get_open_shipments()` met eigen vierkante pin (`open_count`, pixel-spreiding bij samenvallende 0,1°-punten), linkerlijst met bedrijfsnaam (of `"Autobedrijf"` bij `null`), plaats, aantal en `"Locatie bij benadering"`, `DealerSlideOver.tsx` met open ritten + links naar `/shipments/[id]`, verversing bij vensterfocus en schakelaar `"Andere transporteurs tonen"` (standaard uit). Niet-geverifieerde transporteur ziet `"Uw account wordt gecontroleerd. Daarna ziet u autobedrijven met open ritten."`; RPC-fout toont gewone foutmelding zonder demodata.

#### Bedrijfscontrole bij aanmelden (Claude, 30-12)
Besluit Léon: autobedrijven én transporteurs leveren bij het aanmelden bedrijfsgegevens en een bewijs aan. Pas na goedkeuring in Beheer werkt het account volledig. Lokaal getest op PostgreSQL 16 + PostGIS; `0011` staat live (30-12).

- **Migratie `0011_company_verification.sql`:** zonder `is_verified` ziet niemand transporteurs, autobedrijven of open ritten van anderen, plaatst een autobedrijf geen rit en zet een transporteur zich niet op de kaart. Bestaande autobedrijven worden één keer goedgekeurd. Wie daarna bedrijfsnaam, land, KvK- of btw-nummer wijzigt, moet opnieuw goedgekeurd worden (een leeg nummer invullen mag wel).
- **`signupSchema` gewijzigd:** `kvk_number`, `vat_number` en `country_code` zijn nu voor **beide** rollen verplicht. `signupMetadata()` stuurt ze mee.
- **`GET /api/company/verification`** → `CompanyVerification`: `{ status: "approved"|"pending"|"rejected"|"required", rejection_reason, document: { original_filename, created_at }|null, missing_fields }`.
- **`POST /api/company/verification`** (multipart: `file` = PDF, JPG of PNG, max 4 MB; `no_id_copy="true"`) → `201 { status: "pending" }` · `400 invalid_request | invalid_file` · `409 already_verified | profile_incomplete` · `413 file_too_large`. Vereist een sessie. Een nieuw bestand vervangt een bestand dat nog niet beoordeeld is.
- **`GET /api/admin/companies?status=&role=&limit=&offset=`** → `{ companies: AdminCompany[], total }`, beide rollen, met het nieuwste bewijsstuk.
- **`GET /api/admin/companies/[id]/document`** → 302 naar het bestand (link 60 seconden geldig) · `404` als er geen bestand (meer) is.
- **`POST /api/admin/companies/[id]/verify`** body `{ verified: true, document_id }`, `{ verified: true, without_document: true }` of `{ verified: false, reason, document_id? }` → `{ id, is_verified }` · `409 document_changed`.
- **Opruimen:** dagelijkse route (`vercel.json`) verwijdert het bestand 28 dagen na de beslissing; uitkomst en datum blijven. Een nooit beoordeeld bewijs verdwijnt na 88 dagen en de status wordt dan weer `required`. Werkt alleen met `CRON_SECRET` in Vercel.

Taken Antigravity (afgerond op `feat/ui-rollen`):
- [x] **25. Stap 2 van het aanmelden: `/aanmelden/bewijs`** (`src/app/aanmelden/bewijs/page.tsx`, standalone in `AppShell.tsx`): vereist een sessie (anders redirect naar `/login?next=/aanmelden/bewijs`). `RoleSignupForm.tsx` uitgebreid met verplichte `kvk_number`, `vat_number` en `country_code` (beide rollen) en stuurt via `emailRedirectTo` (`/api/auth/callback?next=/aanmelden/bewijs`) én directe sessie naar `/aanmelden/bewijs`. Toont status uit `GET /api/company/verification` (`approved`, `pending`, `rejected` met reden, `required`, plus `missing_fields` met link naar `/profile`), bestandskiezer (PDF/JPG/PNG ≤ 4 MB) en verplicht vinkje `"Dit bestand bevat geen kopie van een identiteitsbewijs of BSN"`.
- [x] **26. Niet goedgekeurd = duidelijke melding, voor beide rollen:** gedeelde `VerificationBanner.tsx` (haalt `GET /api/company/verification` op; toont `"Uw account wordt gecontroleerd"` of knop naar `/aanmelden/bewijs` bij `required`/`rejected`) toegepast op `/map`, `/shipments`, `/shipments/new` en `/driver`. `Nieuwe rit` (2× op `/shipments` + submit op `/shipments/new`) en `Beschikbaar op kaart` + `Bijwerken op kaart` (`/driver`) zijn uitgeschakeld zolang `is_verified !== true`.
- [x] **27. `/admin` voor beide rollen:** volledig over op `GET /api/admin/companies`, `GET /api/admin/companies/[id]/document` en `POST /api/admin/companies/[id]/verify` (ook de menulink-check in `AppShell.tsx` gebruikt nu `/api/admin/companies?limit=1` — **de oude `/api/admin/transporters`-routes worden nergens meer door de UI aangeroepen en mogen weg**). Filter op rol & status, KvK/btw/land, `"Bewijs bekijken"` in nieuw tabblad, `"Goedkeuren"` met `document_id` of aparte bevestiging met `without_document: true`, `"Afwijzen"` / `"Intrekken"` met verplichte reden, automatische lijstverversing bij `409 document_changed`, en de waarschuwing bij transporteurs.
- [x] **28. `/profile`:** controleert vóór opslaan of een goedgekeurd bedrijf bedrijfsnaam, land, ingevuld KvK- of btw-nummer wijzigt (conform `protect_profile_fields` in `0011`), toont de waarschuwing `"Na deze wijziging controleren we uw bedrijf opnieuw. Tot die tijd kunt u geen ritten plaatsen of bekijken."` en vraagt expliciete bevestiging vóór het opslaan.

#### Modellenlijst: merk, model, uitvoering (Claude, 30-12)
Verzoek Léon: kiezen uit merk → model → hoofduitvoering en dan gewicht en maten laten invullen, **ook zonder Nederlands kenteken**. Oorzaak van het handmatige invullen: `/shipments/new` vult nu alleen in na een klik op "RDW check" en alleen bij een NL-kenteken.

- **`GET /api/vehicles/catalog`** → `{ makes: string[] }` · `?make=Volkswagen` → `{ models: string[] }` · `?make=Volkswagen&model=Golf` → `{ versions: CatalogVersion[] }`. Sessie verplicht (`401`). Onbekend merk of model → `200` met lege lijst. Geen env vars en geen migratie.
- **`CatalogVersion`** (`@/lib/vehicles/catalog`, gebruik `import type`): `id, label, body_type, year_from, year_to, weight_kg, length_mm, width_mm, height_mm, wheelbase_mm`. Maten en gewicht kunnen `null` zijn. `label` is klaar om te tonen: `"Stationwagen, 2013 t/m 2020, 4,57 m lang"`. Nieuwste eerst.
- 87 merken, ongeveer 1.190 modellen en 3.300 uitvoeringen (personenauto's en bestelwagens tot 5 ton, vanaf 1998). Campers en vrachtwagens zitten er niet in.
- Bron: open voertuiggegevens met CC0-licentie, commercieel gebruik mag. Volgens de bijsluiter mag een toepassing **niet vermelden dat gegevens van de RDW komen**. Noem de bron dus niet bij deze lijst.
- Bijwerken (bijv. twee keer per jaar): `node scripts/fetch-vehicle-catalog.mjs /tmp/voertuigen` en daarna `node scripts/build-vehicle-catalog.mjs /tmp/voertuigen`. Nieuw model: naam toevoegen in `scripts/vehicle-models.mjs`.

Taken Antigravity (afgerond op `feat/ui-adresboek-modellen`):
- [x] **40. `/shipments/new`: keuzelijsten Merk → Model → Uitvoering** (`VehicleCatalogFields.tsx`, `GET /api/vehicles/catalog`): doorzoekbaar voor elk kentekenland én zonder kenteken, merk en model vrij in te typen (stille terugval op leeg tekstveld), nieuw merk wist model+uitvoering, nieuw model wist uitvoering. Kiezen van een uitvoering vult `weight_kg`, `length_mm`, `width_mm` en `height_mm` (leeg bij `null`), houdt `rdw_verified = false` en `model` = modelnaam, overschrijft nooit kentekencheck- of handmatige waarden tenzij opnieuw gekozen, en toont *"Standaardwaarden voor deze uitvoering. Controleer ze en pas ze zo nodig aan."*
- [x] **41. `/shipments/new`: NL-kenteken automatisch opzoeken** zodra er 6 tekens staan (`normalizePlate`, 400 ms debounce, `AbortController` breekt eerdere aanvraag af). Knop **"Kentekencheck"** blijft voor opnieuw proberen; bij `{ found: false }` en buitenlandse kentekens wordt verwezen naar de merk/model/uitvoering-keuzelijst.
- [x] **42. Uitleg bovenaan `/shipments/new` aangepast:** *"Vul een Nederlands kenteken in of kies merk, model en uitvoering. Gewicht en maten vullen we dan in."*
- [x] **43. Geen RDW meer op het scherm** op `/shipments/new` en `/shipments/[id]`: `"Kentekencheck"`, `"Kenteken gecontroleerd"`, `"Nederland (NL)"`, `"Kenteken gevonden"`, `"Kentekencheck niet bereikbaar"`. Veldnamen (`rdw_verified`) en route `/api/rdw` ongewijzigd.

#### Controle van `feat/ui-rollen` (Claude, 30-12)
Taken 19 t/m 28 gecontroleerd en akkoord. Doorlopen in een browser tegen een lokale Supabase (Auth, PostgREST, Storage, migraties 0001 t/m 0011): aanmelden, e-mail bevestigen, bewijs uploaden en vervangen, afwijzen, goedkeuren, intrekken, kaart en menu per rol. Hersteld:
- **Inloggen kwam terug op `/login`:** het logo linkt naar `/map`, Next haalt die pagina vooraf op en bewaart de omleiding naar `/login`. Gebruik na in- en uitloggen `window.location.assign(...)`, geen `router.push`. Alleen zichtbaar in een productiebuild.
- **Reden bij intrekken:** werd niet bewaard; het bedrijf ziet hem nu net als bij afwijzen.
- `/aanmelden/bewijs` staat in `PROTECTED_PAGE_PREFIXES`; de oude `/api/admin/transporters`-routes zijn weg.

Open voor Antigravity (niet dringend):
- [ ] **29. `/map`, transporteur:** vraagt 500 open ritten op, maar `get_open_shipments` geeft er maximaal 200. Boven de 200 kan een autobedrijf ten onrechte `"Geen open ritten meer gevonden"` tonen. Haal bij een klik de ontbrekende ritten op met `p_shipment_id`.

#### Vrije adresinvoer, adresboek en ritdatums op `/driver` (Claude, 30-12)
Verzoek Léon: een transporteur typt zijn vertrekpunt vrij in, laadt zelf een adresboek in, nieuwe adressen blijven bewaard, en hij kan een vertrek- en/of aankomstdatum invullen. Backend is klaar en getest op een lokale PostgreSQL 16 + PostGIS + PostgREST; **niet** op de live Supabase en niet tegen de echte Mapbox.

- **Migratie `0012_address_book.sql`:** het adresboek is de bestaande tabel `locations` met `owner_id` = gebruiker, dus privé per account (RLS uit 0005). `search_locations` zoekt nu ook op straat en op losse woorden, met eigen adressen bovenaan (laatst gebruikt eerst). Straat mag leeg zijn (alleen een plaats).
- **Migratie `0013_availability_dates.sql`:** `driver_availability.departure_date` en `arrival_date` (`DATE`, los in te vullen, aankomst niet vóór vertrek). `get_live_drivers` geeft beide terug.
- **`GET /api/locations/own?limit=&offset=`** → `{ entries: AddressBookEntry[], total }`.
- **`POST /api/locations/import`** body `{ entries }` (max 1000) → `{ inserted, skipped }` · `400` (niets opgeslagen) · `409 address_book_full`.
- **`POST /api/locations/remember`** body `{ name?, address?, postal_code?, city, country_code }` → `{ location_id, created }`. Bestaat het adres al, dan komt het bovenaan.
- **`PATCH /api/locations/[id]`** (`name, address, postal_code, city, country_code, notes`, alleen wat wijzigt) en **`DELETE /api/locations/[id]`** → `{ location_id }` · `403 not_found_or_forbidden`.
- **`@/lib/locations/import-file`** (browser): `parseAddressFile(file, defaultCountry)` → `{ entries, errors: [{ row, message }], countryAssumed }`, gooit `AddressImportError` met toonbare tekst. Leest `.xlsx` en `.csv`. Ook `ADDRESS_IMPORT_ACCEPT` en `ADDRESS_TEMPLATE_CSV`.
- **`@/lib/locations/geocode`** (browser): `searchPlaces(tekst, token, signal)`, `geocodeAddress(adres of tekst, token)`, `roundForMap(punt)`, `parseGeographyPoint(kolomwaarde)`.
- **`@/lib/validation`**: `tripDatesSchema`, `availabilityExpiresAt({ hours, departure_date, arrival_date })`.

Taken Antigravity (afgerond op `feat/ui-adresboek-modellen`, vanaf `main`):
- [x] **30. `/driver`: vertrekpunt en bestemming vrij intypbaar** (`DriverPlaceInput.tsx`): eerst `GET /api/locations?q=` (leeg veld = laatst gebruikte eigen adressen), daaronder `searchPlaces` (250 ms debounce + `AbortController`), fallback `EUROPE_CITIES` zonder Mapbox-token of bij fout. Getypte tekst zonder keuze opgelost met `geocodeAddress` (fout: *"Dit adres is niet gevonden. Controleer de schrijfwijze."*). Adresboekregel zonder eigen `lat`/`lng` opgelost bij keuze zonder terugschrijven. Privacy: alleen `mapLabel` (`"Venlo, NL"`) + `roundForMap(punt)` opgeslagen in `driver_availability`. Herladen via `parseGeographyPoint(...)`.
- [x] **31. Adressen onthouden:** na geslaagd opslaan op `/driver` stuurt de pagina op de achtergrond `POST /api/locations/remember` (`keepalive: true`, fout genegeerd) voor vertrekpunt en bestemming — niet voor GPS-punten, niet voor openbare catalogusregels (`is_own: false`) en niet voor ongewijzigde herladen labels.
- [x] **32. Adresboek-scherm** (`AddressBookSection.tsx` op `/profile#adresboek`, met directe link *"Adresboek beheren"* bij het vertrekpunt op `/driver`): lijst uit `GET /api/locations/own` met zoekveld, enkel adres toevoegen (`POST /api/locations/import`), inline wijzigen (`PATCH /api/locations/[id]`), verwijderen met 2-staps bevestiging (`DELETE /api/locations/[id]`), en *"Adressen inladen"* (`.xlsx`/`.csv` via `parseAddressFile` met voorbeeld, overgeslagen regels met regelnummer, landkeuze bij `countryAssumed > 0` en *"Voorbeeldbestand downloaden"* met `ADDRESS_TEMPLATE_CSV`).
- [x] **33. Vertrek- en aankomstdatum:** twee losse optionele `<input type="date">` op `/driver` gevalideerd met `tripDatesSchema` (leeg = `null`), vervaltijd via `availabilityExpiresAt(...)` met weergave *"Zichtbaar tot en met ..."*. Datums getoond op `/map` in de lijst en in `DriverSlideOver.tsx` (`"Vertrek 5 jan · Aankomst 7 jan"` via `formatTripDates`, alleen wanneer ingevuld).

#### Homepage (Claude, 30-12)
Teksten en indeling goedgekeurd door Léon op 30-12.
- [x] **44. Openbare homepage op `/`** (Antigravity, branch `feat/ui-homepage`): gebouwd in `src/app/page.tsx` (`force-dynamic` SSR, redirect naar `ROLE_HOME[role]` met sessie, anders openbare homepage zonder app-menu in `AppShell.tsx`), vaste SVG-voorbeeldkaart (`EuropePreviewSvg.tsx`, geen Mapbox/externe calls), exacte teksten uit `docs/HOMEPAGE.md`, prijzen uit `SUBSCRIPTION_PRICES` / `SUBSCRIPTION_TRIAL_DAYS`, `<details>`-FAQ (zonder JS bruikbaar), donker & licht thema. Gecontroleerd door Claude (2-1). **Nog niet mergen** tot `/voorwaarden` en `/privacy` bestaan (taak 6).
- **`src/lib/company.ts`:** `COMPANY` met naam, adres, KVK, btw en e-mail. Gebruik deze constante ook op `/voorwaarden` en `/privacy`; typ de gegevens nergens over.
- Besluiten Léon (2-1): betaling per incasso, één maand opzegtermijn, een jaarabonnement is na een jaar per maand opzegbaar.

#### Feed met updates en herinneringen (Claude, 02-01)
Verzoek Léon: een feed waar een autobedrijf updates van transporteurs ziet en andersom, met herinneringen. Besluit Léon (02-01): alleen automatische berichten, bedrijven plaatsen zelf niets. Backend is klaar en getest op een lokale PostgreSQL 16 + PostGIS; `0014` staat live, maar de routes zijn nog niet ingelogd op de live site getest.

- **Migratie `0014_feed.sql`:** de feed wordt bij het openen berekend uit bestaande gegevens, dus hij is meteen gevuld en een herinnering verdwijnt vanzelf als het werk gedaan is. Geen triggers op ritten. RPC's: `get_feed_updates(p_limit, p_before_at, p_before_id)`, `get_feed_reminders()`, `get_feed_counts()`, `mark_feed_seen(p_seen_at)`. Gebruik in de UI de routes hieronder.
- **`GET /api/feed?limit=30&cursor=`** → `{ updates: FeedItem[], reminders: FeedReminder[], next_cursor: string|null }`. Updates nieuwste eerst, laatste 30 dagen. Herinneringen alleen zonder `cursor`.
- **`GET /api/feed/count`** → `{ new_updates, reminders }`.
- **`POST /api/feed/seen`** body `{ seen_at }` (= `at` van het nieuwste bericht op het scherm, ongewijzigd) → `{ ok: true }`.
- Types `FeedItem` en `FeedReminder` in `src/types/database.ts`. `title`, `body` en `href` zijn kant-en-klaar; `href` kan `null` zijn. Stel in de UI geen eigen teksten samen.

| | Autobedrijf | Transporteur |
|---|---|---|
| Updates | rit aangenomen, geladen, afgeleverd, bod ontvangen, transporteur met vrije plekken, ophalen aangemeld | nieuwe rit (7 dagen), bod geaccepteerd of niet gekozen, rit geannuleerd, machtiging klaar of ingetrokken, ophalen aangemeld |
| Herinneringen | biedingen wachten, geen transporteur bij naderend ophaalmoment, machtiging maken, te laat geladen of afgeleverd | binnenkort of te laat ophalen of afleveren, machtiging ontbreekt (24 uur vooraf), ophalen aanmelden, niet meer op de kaart |

Beide rollen zien ook de uitslag van de bedrijfscontrole. Een autobedrijf ziet nooit iets van een ander autobedrijf. Een transporteur ziet bij nieuwe ritten alleen wat ook in `get_open_shipments` en op de kaart staat.

Taken Antigravity (afgerond op `feat/ui-feed`, vanaf `main`):
- [x] **45. Pagina `/feed`** (`src/app/feed/page.tsx`): bovenaan `"Herinneringen"` (`is_late` in waarschuwingskleur met `"Te laat"`), daaronder `"Updates"` per dag gegroepeerd (`"Vandaag"`, `"Gisteren"`, datum) met icoon per `type`, kant-en-klare `title`/`body`, tijd en stip bij `is_new`. Hele regel klikbaar bij `href`, `"Meer laden"` zolang `next_cursor` gevuld is, lege staat *"Nog geen berichten. Updates over je ritten verschijnen hier vanzelf."*, foutmelding met *"Opnieuw proberen"*. Roept na de eerste pagina `POST /api/feed/seen` met `updates[0].at` aan (niet bij een lege lijst), houdt de stippen zichtbaar tijdens het paginabezoek, en ververst bij terugkeer naar het tabblad en elke 60 seconden zolang zichtbaar.
- [x] **46. Menu-item `"Updates"`** (bel-icoon `Bell`) in `AppShell.tsx` voor beide rollen (zijbalk en mobiele bottom-nav), met `new_updates + reminders` uit `GET /api/feed/count` als bolletje (`"99+"` boven 99, geen bolletje bij 0 of fout). Ververst bij terugkeer naar het tabblad, elke 60 seconden zolang zichtbaar, én direct na `POST /api/feed/seen` via `eurodeck:feed-seen`.

Controle door Claude (02-01): akkoord. Doorlopen in een browser als beide rollen en als niet-goedgekeurd account, tegen een lokale Supabase. Hersteld: `"Te laat"` stond ook bij `"Je staat niet meer op de kaart"`. Open, niet dringend:
- [ ] **47. Mobiel menu, transporteur:** met vijf items past `"Chauffeur-app"` niet meer (375 px breed). Gebruik daar een korter label, bijv. `"Chauffeur"`.

#### Controle van `feat/ui-adresboek-modellen` (Claude, 02-01)
Taken 30 t/m 33 en 40 t/m 43 doorlopen in een browser tegen een lokale database (Mapbox en de kentekencheck nagebootst) en akkoord. Hersteld:
- **`/driver`:** laadicoon bleef draaien na een keuze; een getypt deel van een naam ("ven") kon stil Eindhoven worden; een adresboekregel zonder kaartpunt wordt bij opslaan opnieuw op adres gezocht; datums van een afgelopen rit worden niet opnieuw ingevuld; de tekst "Zichtbaar tot en met" wordt pas in de browser berekend (pagina is vooraf gebouwd).
- **`/shipments/new`:** ander merk of model wist nu ook gewicht en maten die van de vorige uitvoering kwamen; een lopende kentekencheck stopt als kenteken of land wijzigt; de merkenlijst toont alle merken in plaats van de eerste 40.
- **Adresboek:** link springt naar het blok; alle landen uit de import zijn te kiezen; meer dan 1.000 adressen doorzoekbaar; hetzelfde bestand opnieuw kiezen werkt.
- **`/shipments/[id]`:** "RDW geverifieerd" is nu "Kenteken gecontroleerd".

#### Te doen door mens (Léon)
1. [ ] PR beoordelen en mergen; daarna `0008` draaien (ook als een eerdere versie al gedraaid is). Daarna `check_access.sql` draaien en de uitkomst delen.
   - Verifieer alleen echte transportbedrijven: verificatie geeft zicht op de plaats van open ritten.
2. [ ] Na livegang van taak 1: `0009` draaien.
3. [ ] Beslissen over `remove_demo_drivers.sql` (stap 1 in dat bestand toont eerst de rijen).
4. [ ] Supabase: eigen SMTP, Site URL en redirect-URL's op het echte domein. Resend: domein verifiëren. Vercel: alle variabelen uit `.env.example`.
5. [ ] Eén volledige testrit op het echte domein, inclusief mails.
6. [ ] Supabase > Authentication > Sign In / Providers > Email: minimale wachtwoordlengte op 10 (pas dit samen aan met `PASSWORD_MIN_LENGTH`). Laat "huidig wachtwoord verplicht" uit.
7. [ ] Optioneel, bij eigen SMTP: laat de link in het mailsjabloon "Reset password" wijzen naar `{{ .SiteURL }}/api/auth/callback?token_hash={{ .TokenHash }}&type=recovery`. Dan werkt de herstellink ook op een ander apparaat.
8. [x] `0010_open_dealer_map.sql` staat live (30-12). Verifieer nooit een autobedrijf dat zich als transporteur aanmeldt: een geverifieerd account ziet bedrijfsnaam en ophaalplaats van open ritten.
9. [x] `0011` en `CRON_SECRET` staan live (30-12). Wijzig eigen bedrijfsnamen in `/profile` vóór `0011` live gaat; daarna vraagt dat een nieuwe goedkeuring.
10. [x] `0012_address_book.sql` en `0013_availability_dates.sql` staan live (30-12).
11. [x] `0014_feed.sql` staat live (02-01).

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

#### Oude gegevens automatisch verwijderen (Claude, 02-01)
Nodig voor de bewaartermijnen in de privacyverklaring. Geen UI-werk. `0015` staat live sinds 02-01, met akkoord van Léon op de termijnen. Verwijderen is definitief.

- **Migratie `0015_retention.sql`** (alleen service role): `expired_shipment_ids(p_limit)`, `expired_shipment_files(p_ids)`, `delete_expired_shipments(p_ids)`, `purge_expired_availability()` en de tabel `retention_holds`.
- **`GET /api/cron/retention`** (elke nacht, `vercel.json`, met `CRON_SECRET`) → `{ availability, shipments }`. Zonder `0015` geeft de route `500` en verwijdert hij niets.
- **Termijnen:** beschikbaarheid 28 dagen na verlopen, rit met match 3 jaar na aflevering of annulering, rit zonder match 1 jaar na de laatste wijziging. Lopende ritten (`matched`, `loaded`) blijven altijd staan.
- **Geschil:** een regel in `retention_holds` (`shipment_id`, `reason`) houdt een rit vast.
- **Nog niet gebouwd:** accounts verwijderen (2 jaar niet ingelogd, of 3 maanden na opzeggen). Dat kan pas als de app weet wie een abonnement heeft. Een opgezegd account moet tot die tijd met de hand worden verwijderd.

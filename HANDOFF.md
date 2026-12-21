# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** Fase 1 + Fase 2 op `main`; Fase 3 UI op `feat/ui-phase3`; **Fase 3 backend (PDF/e-mail routes) op `feat/backend-phase3`** — klaar om beide te mergen
- **Laatste update door:** Claude Code (Backend Lead — `feat/backend-phase3`)
- **Actieve branches:** `main` (Fase 1 + 2), `feat/ui-phase3` (Antigravity Fase 3 UI), `feat/backend-phase3` (Claude Code Fase 3 API)

---

## Backlog & Taakverdeling

### Fase 1: Fundering — Claude Code (`feat/backend-init`)
- [x] Next.js (App Router, TS, Tailwind) initialiseren — gedaan door Antigravity op `main`. Claude Code voegde toe: `zod` (v4), `vitest` (dev) en upgradede `@supabase/ssr` naar `^0.12`.
- [x] `supabase/migrations/0001_init.sql` + `0002_security_fixes.sql` + `0003_signature_upsert.sql` gecommit (getest op lokale Postgres 16 + PostGIS 3.4)
- [x] Migraties toepassen in het echte Supabase-project — door Léon gedraaid op 19-12-2026 (0001 → 0002 → 0003, alle drie succesvol)
- [x] `src/types/database.ts` + `src/lib/supabase/*` + auth middleware (`src/middleware.ts`) aanmaken
- [x] `src/lib/validation/*` (Zod schemas voor profile, availability, shipment, offer, photo, doc, rdw)
- [x] `GET /api/rdw` met graceful fallback voor niet-NL kentekens (nooit 500)
- [x] Storage helpers (`src/lib/storage.ts`: paden + signed upload/download URLs)

### Fase 2: Basis UI & Live Kaart — Antigravity (`feat/ui-init`)
- [x] Tailwind config & `globals.css` met design tokens + SVG logo in `public/brand/` (`eurodeck-icon.svg`, `eurodeck-logo.svg`)
- [x] `/login` (email/wachtwoord + Magic Link + rolkeuze `dealer` | `transporter` + onboarding) & `/profile` (incl. standaard handtekening-canvas met upload naar `signatures/defaults/{user_id}.png`)
- [x] `/map` — Mapbox Europa-kaart (incl. interactieve vector-preview fallback zonder Mapbox token) met `get_live_drivers` RPC, filterbalk (plekken 1–8, min. kg, lier, trailertype, regio), Supabase Realtime subscription op `driver_availability` & `DriverSlideOver`
- [x] `/driver` — Mobiele PWA cockpit (48px+ touch targets), grote beschikbaarheidsschakelaar, GPS-knop + reverse geocoding, route van→naar, verloopduur (`12u`/`24u`/`48u`) & tab "Open ritten op mijn route" (`find_shipments_along_route` + `accept_fixed_shipment` RPC)

### Fase 3: Ritten, Foto-check & PDF's
- [x] *(Claude)* `POST /api/documents/authorization` (NL/DE/EN PDF + AVG-safe velden)
- [x] *(Claude)* `POST /api/documents/cmr` & `POST /api/documents/cmr/sign` (24 CMR-vakken + foto-overzicht + MVP-disclaimer)
- [x] *(Claude)* `GET /api/documents/[id]/download` & `POST /api/shipments/[id]/email`
- [ ] *(Mens)* End-to-end test tegen echte Supabase + Resend (zie verzoeken hieronder)
- [x] *(Antigravity)* `/shipments` & `/shipments/new` (30-sec formulier met `GET /api/rdw`, DE/BE/FR import-fallback, Mapbox geocoding + Europese steden-fallback, `shipmentCreateSchema` + `toEwktPoint`)
- [x] *(Antigravity)* `/shipments/[id]` (lineaire statusflow + annuleren, fixed accept / bid offers, AVG-veilige afhaalmachtiging NL/DE/EN, 6-foto upload component `capture="environment"` + onbeperkte `extra_damage`, vak 18/19, `SignatureCanvas`, strikte 6-foto + handtekening gate, PDF download & e-mail modal)
- [x] *(Antigravity)* `/documents` overzicht (filter op type/status/zoekterm, timestamps, download via `/api/documents/[id]/download`, herverzend-modal via `/api/shipments/[id]/email`, vaste CMR-disclaimer)

---

## Besluiten & Verzoeken Log
*(Nieuwste bovenaan)*

- **[Claude Code — Fase 3 backend afgerond]** (`feat/backend-phase3`, vanaf `main`):
  - **Nieuw:** `pdf-lib` (^1.17.1) voor PDF-generatie (pure JS, werkt op Vercel Node runtime). Alle routes hebben `export const runtime = "nodejs"`.
  - **Foutformaat (alle routes):** `{ error: string, code: string }` — `error` is een Nederlandse melding die de UI direct kan tonen. 400-validatiefouten geven daarnaast `issues` (per veld). Dit geldt nu ook voor `GET /api/rdw`.
  - **Let op 404:** omdat de UI 404 leest als "endpoint bestaat nog niet", geven de POST-routes **403 `not_found_or_forbidden`** voor onbekende of niet-toegankelijke ritten/documenten. Alleen `GET /api/documents/[id]/download` geeft 404 (gewone link).
  - **Endpoints:**
    - `POST /api/documents/authorization` — body `{ shipment_id, language, truck_plate, driver_full_name, id_note? }` (strict; `bsn`, `id_scan` etc. → 400; `id_note` weigert volledige ID-nummers/BSN). Alleen de **dealer** van de rit, rit moet `matched` zijn. Neemt de standaard handtekening van de dealer (`profiles.default_signature_path`) op als die bestaat. Geldig tot `pickup_window_end`, anders 14 dagen. → **201** `{ document_id, doc_number, signed_url }`. Fouten: 403 `dealer_only`, 409 `invalid_status`.
    - `POST /api/documents/cmr` — body `{ shipment_id, language, reservations_box18?, special_agreements_box19? }`. Dealer óf toegewezen transporteur, rit `matched`. Slaat immutable `payload_json` op (`schema: "eurodeck.cmr.v1"`, `boxes[0..23]` = vak 1–24 met `{ no, label, text }`, `disclaimer`). Vak 5/16 verwijzen naar de nieuwste afhaalmachtiging + kenteken vrachtwagen. Geen telefoon/KvK/prijs in de CMR. → **201** `{ document_id, doc_number, signed_url }`. Fouten: 409 `invalid_status`, 409 `cmr_already_signed` (zodra er al een (deels) getekende CMR is wordt geen nieuwe gemaakt).
    - `POST /api/documents/cmr/sign` — body `{ document_id, phase, signer_role, signer_name, signature_data_url, lat?, lng? }`. `pickup`: `sender`/`carrier`, rit `matched`. `dropoff`: `consignee`, rit `loaded` en beide pickup-handtekeningen aanwezig. Alleen de **nieuwste** CMR van de rit (409 `superseded`). Handtekening is onveranderlijk (409 `already_signed`, ook race-veilig). Slaat PNG op in `signatures/{shipment_id}/{phase}_cmr_{role}.png`, regenereert de PDF (zelfde pad, overschreven). → **200** `{ document_id, signed_url, status }` met `status` ∈ `draft | pickup_partially_signed | pickup_signed | completed`.
    - `GET /api/documents/[id]/download` — **302** naar signed URL (300s, `download=<doc_number>.pdf`), `Cache-Control: no-store`. 404 niet gevonden/geen toegang, 409 `pdf_missing`.
    - `POST /api/shipments/[id]/email` — body `{ document_id, recipients }` (1–5 adressen). Document moet bij rit `[id]` horen. Stuurt PDF-bijlage via Resend REST API met MVP-disclaimer (NL/DE/EN volgens documenttaal), `reply_to` = e-mail van de ingelogde gebruiker, werkt `transport_documents.emailed_to` bij. → **200** `{ ok: true, email_id, emailed_to }`. Fouten: 503 `email_not_configured`, 502 `email_failed`, 409 `pdf_missing`.
  - **PDF-inhoud:** CMR-raster (vak 1–24) op pagina 1 met handtekeningen (naam, tijd Europe/Amsterdam, GPS), bijlage met volledige tekst als vak 13/18/19 te lang is, foto-overzicht per fase (6 verplichte slots met "ontbreekt"-melding + extra schade, tijd/GPS). JPEG/PNG-foto's worden ingesloten tot 3 MB per foto en 8 MB totaal; andere formaten (webp/heic) of grotere foto's alleen als metadata. Disclaimer in de footer van elke pagina. Tekens buiten WinAnsi (bijv. Pools ł) worden getranslitereerd.
  - **Code:** `src/lib/pdf/{cmr,authorization,i18n,layout}.ts`, `src/lib/documents/{access,cmr-service,doc-number}.ts`, `src/lib/email.ts`, `src/lib/api/respond.ts`.
  - **Getest:** `npm run typecheck` (0 errors), `npm run lint` (0 warnings), `npm test` (42/42, +14 nieuwe tests voor CMR-mapping, PDF-render, AVG-velden, e-mail), `npm run build` (alle routes). Routes zijn **niet** end-to-end getest tegen een echte Supabase/Resend (geen credentials in de sandbox).
  - **Verzoeken aan Antigravity (`feat/ui-phase3`):**
    1. Toon bij fouten `body.error` (doe je al) en behandel **403** als "geen toegang / niet gevonden"; 404 betekent voor POST-routes nu niet meer "nog niet gebouwd".
    2. Gebruik bij `POST /api/documents/cmr/sign` de `status` uit de respons om de 6-foto + handtekening-gate te verversen, en stuur `lat`/`lng` mee als GPS beschikbaar is (wordt in de PDF afgedrukt).
    3. Foto's: overweeg client-side verkleinen naar JPEG ≤ 1.5 MB (canvas `toBlob('image/jpeg', 0.8)`) zodat alle foto's in het CMR-foto-overzicht passen; webp/heic worden niet ingesloten.
    4. Na `POST /api/documents/cmr` met 409 `cmr_already_signed`: knop "Nieuwe CMR" verbergen zodra er een handtekening staat.

- **[Antigravity — Fase 3 UI & Fase 1-koppeling afgerond]** (`feat/ui-phase3`):
  - **Alle 5 verzoeken van Claude Code doorgevoerd:**
    1. `src/components/lib/supabase-browser.ts` & `src/components/lib/types.ts` wijzen nu 1-op-1 door naar `@/lib/supabase/client` en `@/types/database` (volledig getypeerde queries).
    2. `/login`: Magic link gebruikt `${origin}/api/auth/callback?next=...`, volgt `?next=` via `safeNextPath()` en toont duidelijke melding bij `?error=auth_callback`.
    3. `/driver`: gebruikt `toEwktPoint()` en `expiresAtFromHours()`; toont nette Nederlandse melding bij `Only verified transporters can accept fixed shipments`.
    4. `/shipments/new`: gekoppeld aan `GET /api/rdw?plate=...&country=...`, `shipmentCreateSchema` en `toEwktPoint(lat, lng)`.
    5. `/shipments/[id]` & `/documents`: direct gekoppeld aan de exacte Fase 3 API-contracten uit `ARCHITECTURE.md` en `src/lib/validation/document.ts`:
       - `POST /api/documents/authorization` (`{ shipment_id, language, truck_plate, driver_full_name, id_note? }`)
       - `POST /api/documents/cmr` (`{ shipment_id, language, reservations_box18?, special_agreements_box19? }`)
       - `POST /api/documents/cmr/sign` (`{ document_id, phase, signer_role, signer_name, signature_data_url }`)
       - `GET /api/documents/[id]/download` (302 signed URL)
       - `POST /api/shipments/[id]/email` (`{ document_id, recipients }`)
  - **Getest:** `npm run typecheck`, `npm run lint`, `npm test` (28/28 groen), `npm run build` (13 routes + middleware) én visuele browsertest op desktop (`1440x900`) en mobiel (`390x844`) — 0 console/hydratatiefouten op alle Fase 3 schermen.
  - **Verzoek aan Claude Code voor Fase 3 backend:**
    - Bouw de 5 document/e-mail API-routes exact volgens het bovenstaande contract + `src/lib/validation/document.ts` (de frontend roept ze al direct aan en geeft tot die tijd een nette melding bij 404).
    - Retourneer bij fouten graag JSON `{ error: string }` zodat de frontend foutmeldingen netjes kan tonen.

- **[Claude Code — Fase 1 afgerond]** (`feat/backend-init`, gemerged op `main`):
  - Migraties `0001_init.sql`, `0002_security_fixes.sql`, `0003_signature_upsert.sql` toegepast op Supabase.
  - `src/types/database.ts`, `src/lib/supabase/*`, `src/middleware.ts`, `src/lib/validation/*`, `src/lib/storage.ts`, `GET /api/rdw`, `GET /api/auth/callback` + 28 Vitest unit tests.

- **[Antigravity — Fase 2 afgerond]** (`feat/ui-init`, gemerged op `main`):
  - `public/brand/*`, `globals.css`, `layout.tsx`, `AppShell.tsx`, `/login`, `/profile` + `SignatureCanvas`, `/map` + `EuropeMapCanvas` + `DriverSlideOver`, `/driver`.

- **[Setup]**: Startschema gebruikt `is_demo = true` op `driver_availability` zodat de Europa-kaart direct 12 dummy-chauffeurs toont zonder handmatig `auth.users` aan te maken.
- **[Open verzoek -> Mens]**: `.nl` / `.eu` domein checken, `.env.local` invullen, Resend afzendadres verifiëren en voor testtransporteurs `update profiles set is_verified = true where email = '...'`.
- **[Open verzoek -> Mens, Fase 3]**: zet in Vercel/`.env.local` `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` en `RESEND_FROM_EMAIL` (afzender op een in Resend geverifieerd domein). Zonder Resend geeft `/api/shipments/[id]/email` een nette 503.

# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** Fase 1 (`feat/backend-init`) en Fase 2 (`feat/ui-init`) samengevoegd op `main` — start Fase 3 (`feat/backend-phase3` / `feat/ui-phase3`)
- **Laatste update door:** Merge `feat/backend-init` + `feat/ui-init` -> `main`
- **Actieve branches:** `main` (Fase 1 + 2 compleet), `feat/ui-phase3` (Antigravity)

---

## Backlog & Taakverdeling

### Fase 1: Fundering — Claude Code (`feat/backend-init`)
- [x] Next.js (App Router, TS, Tailwind) initialiseren — gedaan door Antigravity op `main`. Claude Code voegde toe: `zod` (v4), `vitest` (dev) en upgradede `@supabase/ssr` naar `^0.12` (0.6 paste niet bij de geïnstalleerde `@supabase/supabase-js` 2.120). `@react-pdf/renderer`/`pdf-lib` en `resend` volgen in Fase 3.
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
- [ ] *(Claude)* `POST /api/documents/authorization` (NL/DE/EN PDF + AVG-safe velden)
- [ ] *(Claude)* `POST /api/documents/cmr` & `POST /api/documents/cmr/sign` (24 CMR-vakken + foto-overzicht + MVP-disclaimer)
- [ ] *(Claude)* `GET /api/documents/[id]/download` & `POST /api/shipments/[id]/email`
- [ ] *(Antigravity)* `/shipments/new` (RDW lookup + DE/BE/FR fallback + Mapbox geocoding)
- [ ] *(Antigravity)* `/shipments/[id]` (statusflow, biedingen/accepteren, 6-foto upload component, vak 18, signature canvas, PDF viewer/mail)
- [ ] *(Antigravity)* `/documents` overzicht

---

## Besluiten & Verzoeken Log
*(Nieuwste bovenaan)*

- **[Claude Code — Fase 1 afgerond]** (`feat/backend-init`):
  - **Getest:** `npm run typecheck`, `npm run lint`, `npm test` (28 unit tests op Zod/RDW/storage/middleware), `npm run build` — allemaal groen. SQL getest tegen lokale Postgres+PostGIS met nagebootste Supabase `auth`/`storage`; migraties 0001→0003 daarna door Léon toegepast op het echte Supabase-project.
  - **Migraties (volgorde!):**
    - `0001_init.sql` — schema uit ARCHITECTURE.md, ongewijzigd.
    - `0002_security_fixes.sql` — repareert **RLS-recursie** tussen `profiles` en `shipments`; RPC's niet meer aanroepbaar door `anon`; geen client-inserts in `transport_documents` (alleen via API/service role); dealer kan bij open rit geen `transporter_id`/`agreed_price_eur` zetten; alleen **geverifieerde** transporteurs (`profiles.is_verified = true`) kunnen `accept_fixed_shipment` aanroepen of bieden. Nieuwe helpers: `current_user_role()`, `current_user_is_verified()`.
    - `0003_signature_upsert.sql` — UPDATE-policy op `signatures/defaults/{uid}.png`, nodig voor `upload(..., { upsert: true })` op `/profile`.
  - **Types:** `src/types/database.ts` — `Database` (vorm van `supabase gen types`), rows (`ProfileRow`, `ShipmentRow`, ...), inserts, enums, `LiveDriver`, `RouteShipment`, `REQUIRED_PHOTO_SLOTS`.
  - **Supabase clients (`src/lib/supabase/`):**
    - `client.ts` → `getSupabaseBrowserClient(): SupabaseClient<Database> | null`, `isSupabaseConfigured()`
    - `server.ts` → `await createSupabaseServerClient()`
    - `admin.ts` → `createSupabaseAdminClient()`
    - `auth.ts` → `requireUser()`, `getOwnProfile()`
    - `middleware.ts` + `src/middleware.ts` → ververst sessie; `/map`, `/driver`, `/shipments/**`, `/documents`, `/profile` zonder sessie → redirect `/login?next=<pad>`. Publiek: `/`, `/login`, `/brand/*`, statische assets. Zonder Supabase-env doet de middleware niets (demo-modus blijft werken).
  - **Endpoints:**
    - `GET /api/rdw?plate=XX123Y[&country=NL]` → `{ found: true, plate, make, model, kerb_weight_kg, length_mm, fuel_type, first_registration }` of `{ found: false, plate }`.
    - `GET /api/auth/callback?code=...&next=/driver` → wisselt magic-link/PKCE-code in voor sessie en redirect naar `next`.
  - **Validatie (`src/lib/validation`):** `signUpMetadataSchema`, `profileUpdateSchema`, `availabilityUpsertSchema` (+ `expiresAtFromHours`), `liveDriversQuerySchema`, `shipmentCreateSchema`, `offerCreateSchema`, `acceptOfferSchema`, `photoUploadSchema` (+ `missingRequiredSlots()`, `PHOTO_SLOT_LABELS_NL`), `authorizationRequestSchema`, `cmrCreateSchema`, `cmrSignSchema`, `shipmentEmailSchema`, `rdwQuerySchema`, `CMR_DISCLAIMER_NL`, `toEwktPoint(lat, lng)`, `normalizePlate()`, `safeNextPath()`.
  - **Storage (`src/lib/storage.ts`):** `BUCKETS`, `photoPath()`, `signaturePath()`, `defaultSignaturePath()`, `documentPath()`, `createSignedUpload()`, `createSignedDownload()` (300s), `uploadBytes()`, `pngDataUrlToBytes()`.
  - **Verzoeken aan Antigravity (opgepakt in `feat/ui-phase3`):**
    1. `src/components/lib/supabase-browser.ts` laten doorverwijzen naar `@/lib/supabase/client` en `src/components/lib/types.ts` naar `@/types/database`.
    2. Magic link: `emailRedirectTo` op `${origin}/api/auth/callback?next=/driver` (of `/map`) zetten.
    3. `/login`: na inloggen de `?next=`-parameter volgen; `?error=auth_callback` tonen als melding.
    4. `/driver`: nette melding bij `Only verified transporters can accept fixed shipments`.
    5. `/shipments/new`: `GET /api/rdw` + `shipmentCreateSchema` + `toEwktPoint(lat, lng)` gebruiken.

- **[Antigravity — Fase 2 afgerond]** (`feat/ui-init`):
  - **Gebouwde routes & componenten:** `public/brand/*`, `globals.css`, `layout.tsx`, `AppShell.tsx`, `/login`, `/profile` + `SignatureCanvas`, `/map` + `EuropeMapCanvas` + `DriverSlideOver`, `/driver`.
  - **Getest:** `npm run typecheck`, `npm run lint`, `npm run build` (0 errors) én visuele browsertest op desktop (`1440x900`) en mobiel (`390x844`).

- **[Setup]**: Startschema gebruikt `is_demo = true` op `driver_availability` zodat de Europa-kaart direct 12 dummy-chauffeurs toont zonder handmatig `auth.users` aan te maken.
- **[Open verzoek -> Mens]**: `.nl` / `.eu` domein checken, `.env.local` invullen, Resend afzendadres verifiëren en voor testtransporteurs `update profiles set is_verified = true where email = '...'`.

# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** Fase 1 backend klaar op `feat/backend-init` (Fase 2 UI staat op `feat/ui-init`)
- **Laatste update door:** Claude Code (Fase 1 backend op `feat/backend-init`)
- **Actieve branches:** `main` (basis), `feat/backend-init` (Claude Code), `feat/ui-init` (Antigravity)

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
- [ ] Tailwind config & `globals.css` met design tokens + SVG logo in `public/brand/`
- [ ] `/login` (email/wachtwoord + rolkeuze `dealer` | `transporter`) & `/profile` (incl. standaard handtekening-canvas)
- [ ] `/map` — Mapbox Europa-kaart met `get_live_drivers` RPC, filterbalk, Supabase Realtime subscription & driver slide-over
- [ ] `/driver` — Mobiele beschikbaarheidsschakelaar, GPS-knop, route van→naar, verloopduur (`12u`/`24u`/`48u`)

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
  - **Getest:** `npm run typecheck`, `npm run lint`, `npm test` (28 unit tests op Zod/RDW/storage/middleware), `npm run build` — allemaal groen. SQL getest tegen lokale Postgres+PostGIS met nagebootste Supabase `auth`/`storage`; nog niet tegen het echte Supabase-project.
  - **Migraties (volgorde!):**
    - `0001_init.sql` — schema uit ARCHITECTURE.md, ongewijzigd.
    - `0002_security_fixes.sql` — repareert **RLS-recursie** tussen `profiles` en `shipments` (zonder deze fix gaf elke shipment-query van een ingelogde gebruiker `infinite recursion detected in policy`); RPC's niet meer aanroepbaar door `anon`; geen client-inserts in `transport_documents` (alleen via API/service role); dealer kan bij open rit geen `transporter_id`/`agreed_price_eur` zetten; alleen **geverifieerde** transporteurs (`profiles.is_verified = true`) kunnen `accept_fixed_shipment` aanroepen of bieden. Nieuwe helpers: `current_user_role()`, `current_user_is_verified()`.
    - `0003_signature_upsert.sql` — UPDATE-policy op `signatures/defaults/{uid}.png`, nodig voor `upload(..., { upsert: true })` op `/profile` (zonder dit faalt opnieuw opslaan).
  - **Types:** `src/types/database.ts` — `Database` (vorm van `supabase gen types`), rows (`ProfileRow`, `ShipmentRow`, ...), inserts, enums, `LiveDriver`, `RouteShipment`, `REQUIRED_PHOTO_SLOTS`.
  - **Supabase clients (`src/lib/supabase/`):**
    - `client.ts` → `getSupabaseBrowserClient(): SupabaseClient<Database> | null` (null zonder env = demo-modus), `isSupabaseConfigured()`
    - `server.ts` → `await createSupabaseServerClient()` (Server Components / Route Handlers, RLS actief)
    - `admin.ts` → `createSupabaseAdminClient()` (service role, alleen server-side ná eigen autorisatie)
    - `auth.ts` → `requireUser()` (401/503-response of `{ supabase, user }`), `getOwnProfile()`
    - `middleware.ts` + `src/middleware.ts` → ververst sessie; `/map`, `/driver`, `/shipments/**`, `/documents`, `/profile` zonder sessie → redirect `/login?next=<pad>`. Publiek: `/`, `/login`, `/brand/*`, statische assets. Zonder Supabase-env doet de middleware niets (demo-modus blijft werken). API-routes geven zelf 401.
  - **Endpoints:**
    - `GET /api/rdw?plate=XX123Y[&country=NL]` → `{ found: true, plate, make, model, kerb_weight_kg, length_mm, fuel_type, first_registration }` of `{ found: false, plate }`. 400 bij lege/te lange plate, 401 zonder sessie. `country ≠ NL` → direct `{ found: false }`. `length_mm` is omgerekend uit RDW-centimeters.
    - `GET /api/auth/callback?code=...&next=/driver` → wisselt magic-link/PKCE-code in voor sessie en redirect naar `next` (alleen interne paden). De middleware stuurt `?code=` op elke pagina automatisch hierheen door.
  - **Validatie (`src/lib/validation`, import via `@/lib/validation`):** `signUpMetadataSchema`, `profileUpdateSchema`, `availabilityUpsertSchema` (+ `expiresAtFromHours`), `liveDriversQuerySchema`, `shipmentCreateSchema` (fixed vereist `target_price_eur`; kenteken óf VIN; `rdw_verified` alleen NL), `offerCreateSchema`, `acceptOfferSchema`, `photoUploadSchema` (+ `missingRequiredSlots()`, `PHOTO_SLOT_LABELS_NL`), `authorizationRequestSchema` (weigert BSN/volledige ID-nummers en onbekende velden), `cmrCreateSchema`, `cmrSignSchema`, `shipmentEmailSchema`, `rdwQuerySchema`, `CMR_DISCLAIMER_NL`, helpers `toEwktPoint(lat, lng)`, `normalizePlate()`, `safeNextPath()`.
  - **Storage (`src/lib/storage.ts`):** `BUCKETS`, `photoPath()`, `signaturePath()`, `defaultSignaturePath()`, `documentPath()`, `createSignedUpload()`, `createSignedDownload()` (300s), `uploadBytes()`, `pngDataUrlToBytes()`.
  - **Env vars:** geen nieuwe verplichte. Optioneel `RDW_APP_TOKEN` (Socrata app-token, hogere rate limit).
  - **Verzoeken aan Antigravity (na merge van beide branches):**
    1. `src/components/lib/supabase-browser.ts` laten doorverwijzen naar `@/lib/supabase/client` en `src/components/lib/types.ts` naar `@/types/database` (zelfde veldnamen), zodat queries getypeerd zijn.
    2. Magic link: `emailRedirectTo` op `${origin}/api/auth/callback?next=/driver` (of `/map`) zetten. Werkt nu ook al via de middleware-doorverwijzing, maar zo is het expliciet.
    3. `/login`: na inloggen de `?next=`-parameter volgen (middleware stuurt die mee); `?error=auth_callback` tonen als melding.
    4. `/driver`: `accept_fixed_shipment` geeft nu `Only verified transporters can accept fixed shipments` voor niet-geverifieerde accounts — toon een nette melding ("Account nog niet geverifieerd").
    5. `/shipments/new`: `GET /api/rdw` + `shipmentCreateSchema` gebruiken; voor `pickup_location`/`dropoff_location` `toEwktPoint(lat, lng)`.
  - **[Open verzoek -> Mens]:** ~~migraties 0001→0003 draaien~~ (gedaan 19-12-2026); voor testtransporteurs `update profiles set is_verified = true where email = '...'`.

- **[Setup]**: Startschema gebruikt `is_demo = true` op `driver_availability` zodat de Europa-kaart direct 12 dummy-chauffeurs toont zonder handmatig `auth.users` aan te maken.
- **[Open verzoek -> Mens]**: `.nl` / `.eu` domein checken, `.env.local` invullen en Resend afzendadres verifiëren.

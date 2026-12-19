# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** Fase 1 + Fase 2 op `main`; **Antigravity Fase 3 UI compleet op `feat/ui-phase3`** — wacht op Claude Code Fase 3 PDF/E-mail routes
- **Laatste update door:** Antigravity (Frontend Lead — `feat/ui-phase3`)
- **Actieve branches:** `main` (Fase 1 + 2 compleet), `feat/ui-phase3` (Antigravity Fase 3 UI + Fase 1 integraties)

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
- [ ] *(Claude)* `POST /api/documents/authorization` (NL/DE/EN PDF + AVG-safe velden)
- [ ] *(Claude)* `POST /api/documents/cmr` & `POST /api/documents/cmr/sign` (24 CMR-vakken + foto-overzicht + MVP-disclaimer)
- [ ] *(Claude)* `GET /api/documents/[id]/download` & `POST /api/shipments/[id]/email`
- [x] *(Antigravity)* `/shipments` & `/shipments/new` (30-sec formulier met `GET /api/rdw`, DE/BE/FR import-fallback, Mapbox geocoding + Europese steden-fallback, `shipmentCreateSchema` + `toEwktPoint`)
- [x] *(Antigravity)* `/shipments/[id]` (lineaire statusflow + annuleren, fixed accept / bid offers, AVG-veilige afhaalmachtiging NL/DE/EN, 6-foto upload component `capture="environment"` + onbeperkte `extra_damage`, vak 18/19, `SignatureCanvas`, strikte 6-foto + handtekening gate, PDF download & e-mail modal)
- [x] *(Antigravity)* `/documents` overzicht (filter op type/status/zoekterm, timestamps, download via `/api/documents/[id]/download`, herverzend-modal via `/api/shipments/[id]/email`, vaste CMR-disclaimer)

---

## Besluiten & Verzoeken Log
*(Nieuwste bovenaan)*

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

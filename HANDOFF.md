# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** **MVP v1 compleet op `main`** (Fase 1, Fase 2 & Fase 3 backend + frontend samengevoegd + integratie-polish doorgevoerd)
- **Laatste update door:** Antigravity (Merge Fase 3 backend + UI -> `main` + 4 polish-verzoeken)
- **Actieve branches:** `main` (volledige MVP)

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
- [x] *(Antigravity)* `/shipments` & `/shipments/new` (30-sec formulier met `GET /api/rdw`, DE/BE/FR import-fallback, Mapbox geocoding + Europese steden-fallback, `shipmentCreateSchema` + `toEwktPoint`)
- [x] *(Antigravity)* `/shipments/[id]` (lineaire statusflow + annuleren, fixed accept / bid offers, AVG-veilige afhaalmachtiging NL/DE/EN, 6-foto upload component `capture="environment"` + client-side JPEG-compressie ≤ 1,5 MB + onbeperkte `extra_damage`, vak 18/19, `SignatureCanvas` met GPS, strikte 6-foto + handtekening gate, PDF download & e-mail modal)
- [x] *(Antigravity)* `/documents` overzicht (filter op type/status/zoekterm, timestamps, download via `/api/documents/[id]/download`, herverzend-modal via `/api/shipments/[id]/email`, vaste CMR-disclaimer)
- [ ] *(Mens)* End-to-end test tegen echte Supabase + Resend + Vercel deploy

---

## Besluiten & Verzoeken Log
*(Nieuwste bovenaan)*

- **[Antigravity — Merge Fase 3 + 4 Integratie-verzoeken doorgevoerd]** (`main`):
  - `origin/feat/backend-phase3` en `feat/ui-phase3` samengevoegd op `main`.
  - Alle 4 verzoeken van Claude Code verwerkt:
    1. Foutafhandeling opgeschoond (`EmailDocumentModal.tsx` & `/shipments/[id]/page.tsx`): oude 404-placeholdertekst verwijderd; toont `body.error` en handelt `403` netjes af als *"Geen toegang of niet gevonden"*.
    2. `POST /api/documents/cmr/sign`: stuurt browser-GPS (`lat`/`lng`, 2,5s timeout) mee voor op de CMR-PDF en verwerkt `body.status` (`draft | pickup_partially_signed | pickup_signed | completed`) + `loadData()` om de 6-foto + handtekening-gate direct bij te werken.
    3. `SixPhotoChecklist.tsx`: client-side canvas compressie naar JPEG (`image/jpeg`, max 1600px, ≤ 1,5 MB) zodat alle foto's direct in Claude's CMR-PDF foto-overzicht passen (ook vanaf mobiele camera's); stuurt waar beschikbaar ook GPS-coördinaten mee.
    4. `/shipments/[id]/page.tsx`: knop *"Digitale CMR aanmaken / bijwerken"* en vak 18/19-velden worden automatisch vergrendeld/verborgen zodra er een handtekening op de CMR staat (voorkomt `409 cmr_already_signed`).

- **[Claude Code — Fase 3 backend afgerond]** (`feat/backend-phase3`, gemerged op `main`):
  - `pdf-lib` (^1.17.1) PDF-engine (`src/lib/pdf/{cmr,authorization,i18n,layout}.ts`), 5 API-routes (`POST /api/documents/authorization`, `POST /api/documents/cmr`, `POST /api/documents/cmr/sign`, `GET /api/documents/[id]/download`, `POST /api/shipments/[id]/email`), Resend integratie (`src/lib/email.ts`), en 42/42 Vitest tests groen.

- **[Antigravity — Fase 3 UI & Fase 1-koppeling afgerond]** (`feat/ui-phase3`, gemerged op `main`):
  - Alle 5 Fase 1-koppelverzoeken + `/shipments`, `/shipments/new`, `/shipments/[id]`, `/documents`.

- **[Claude Code — Fase 1 afgerond]** (`feat/backend-init`, gemerged op `main`):
  - Migraties `0001_init.sql`, `0002_security_fixes.sql`, `0003_signature_upsert.sql` toegepast op Supabase + `src/types/database.ts`, `src/lib/supabase/*`, `src/middleware.ts`, `src/lib/validation/*`, `src/lib/storage.ts`, `GET /api/rdw`, `GET /api/auth/callback`.

- **[Antigravity — Fase 2 afgerond]** (`feat/ui-init`, gemerged op `main`):
  - `public/brand/*`, `globals.css`, `layout.tsx`, `AppShell.tsx`, `/login`, `/profile` + `SignatureCanvas`, `/map` + `EuropeMapCanvas` + `DriverSlideOver`, `/driver`.

- **[Open verzoek -> Mens (Live Launch Checklist)]**:
  1. Vul `.env.local` en Vercel env vars in: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `NEXT_PUBLIC_APP_URL`.
  2. Verifieer testtransporteur in Supabase SQL Editor: `update profiles set is_verified = true where email = '...';`
  3. Controleer `.nl` / `.eu` domein en verifieer afzenddomein in Resend.

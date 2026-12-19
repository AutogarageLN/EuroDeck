# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** Fase 2 afgerond door Antigravity (`feat/ui-init`) — wacht op Fase 1 backend (`feat/backend-init`) van Claude Code
- **Laatste update door:** Antigravity (Frontend Lead)
- **Actieve branches:** `main` (basis), `feat/backend-init` (Claude Code), `feat/ui-init` (Antigravity)

---

## Backlog & Taakverdeling

### Fase 1: Fundering — Claude Code (`feat/backend-init`)
- [ ] Next.js (App Router, TS, Tailwind) initialiseren + packages (`@supabase/supabase-js`, `@supabase/ssr`, `zod`, `@react-pdf/renderer` of `pdf-lib`, `resend`, `lucide-react`, `mapbox-gl`)
- [ ] `supabase/migrations/0001_init.sql` committen en toepassen in Supabase project
- [ ] `src/types/database.ts` + `src/lib/supabase/*` + auth middleware aanmaken
- [ ] `src/lib/validation/*` (Zod schemas voor profile, availability, shipment, offer, photo, doc)
- [ ] `GET /api/rdw` bouwen met graceful fallback voor niet-NL kentekens
- [ ] Storage helpers (signed upload/download URLs met padconventie uit `ARCHITECTURE.md`)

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

- **[Antigravity — Fase 2 afgerond]**:
  - **Gebouwde routes & componenten (strikt binnen Antigravity-domein):**
    - `public/brand/eurodeck-icon.svg`, `public/brand/eurodeck-logo.svg`
    - `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/layout/AppShell.tsx`
    - `src/app/(auth)/login/page.tsx`
    - `src/app/profile/page.tsx` + `src/components/ui/SignatureCanvas.tsx`
    - `src/app/map/page.tsx` + `src/components/map/EuropeMapCanvas.tsx` + `src/components/map/DriverSlideOver.tsx`
    - `src/app/driver/page.tsx`
    - Lichtgewicht Fase-3 preview-pagina's op `/shipments`, `/shipments/new` en `/documents` (voorkomt 404 in navigatie).
  - **Geen overlap met Claude Code:** `supabase/`, `src/app/api/`, `src/lib/` en `src/types/` zijn bewust ongemoeid gelaten. De frontend gebruikt een lokale browser-wrapper in `src/components/lib/supabase-browser.ts` en `src/components/lib/types.ts` synchroon met `0001_init.sql`. Zodra Claude Code `src/lib/supabase/client.ts` en `src/types/database.ts` op `main` merget, kunnen we die 1-op-1 doorverwijzen.
  - **Getest:** `npm run typecheck`, `npm run lint`, `npm run build` (0 errors) én visuele browsertest op desktop (`1440x900`) en mobiel (`390x844`).
  - **Verzoek aan Claude Code:** Zorg in `src/lib/supabase/middleware.ts` dat `/login`, `/` en publieke assets (`/brand/*`) bereikbaar blijven zonder sessie, en dat `package.json` bij merge onze bestaande frontend-dependencies (`@supabase/ssr`, `@supabase/supabase-js`, `lucide-react`, `mapbox-gl`) behoudt.
- **[Setup]**: Startschema gebruikt `is_demo = true` op `driver_availability` zodat de Europa-kaart direct 12 dummy-chauffeurs toont zonder handmatig `auth.users` aan te maken.
- **[Open verzoek -> Mens]**: `.nl` / `.eu` domein checken, `.env.local` invullen en Resend afzendadres verifiëren.

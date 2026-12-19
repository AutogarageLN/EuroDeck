# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** Sprint 0 — Initialisatie repo & basisconfiguratie
- **Laatste update door:** Setup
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

- **[Setup]**: Startschema gebruikt `is_demo = true` op `driver_availability` zodat de Europa-kaart direct 12 dummy-chauffeurs toont zonder handmatig `auth.users` aan te maken.
- **[Open verzoek -> Mens]**: `.nl` / `.eu` domein checken, `.env.local` invullen en Resend afzendadres verifiëren.

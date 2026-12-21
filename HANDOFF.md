# HANDOFF.md — Gedeeld Werklogboek (Claude Code <-> Antigravity)

> Regel: altijd als laatste stap vóór `git push` bijwerken. Alleen feitelijk voltooide en geteste onderdelen op `[x]` zetten.

## Huidige Status
- **Fase:** **MVP v1 compleet op `main` — Matte Enterprise B2B SaaS UI (Donker + Licht) doorgevoerd**
- **Laatste update door:** Antigravity (Frontend Lead — Matte Enterprise Redesign)
- **Actieve branches:** `main` (volledige MVP + Matte Enterprise UI)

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

---

## Besluiten & Verzoeken Log
*(Nieuwste bovenaan)*

- **[Antigravity — Matte Enterprise UI Redesign]** (`main`):
  - **Kaartlibrary:** gekozen voor **`leaflet` + CartoDB Dark Matter / Positron** op `/map` (geen betaalde Mapbox-tiles nodig; wisselt direct tussen donkere en lichte cartografie op basis van `ThemeProvider`). `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` blijft optioneel gebruikt voor adres-autocomplete (`AddressAutocomplete.tsx`) en reverse geocoding (`europe-cities.ts`) met directe Europese steden-fallback.
  - **Geen backend-wijzigingen:** `supabase/**`, `src/app/api/**`, `src/lib/**` en `src/types/**` zijn volledig ongemoeid gebleven.
  - **Getest:** `npm run typecheck` (0 errors), `npm run lint` (0 warnings), `npm test` (42/42 groen), `npm run build` (18 routes + middleware). Browsertest bevestigde auth-middleware op live `.env.local` (redirect naar `/login?next=...`) en het nieuwe Matte Enterprise design op `1440px` en `390px`.
  - **Open verzoeken aan Backend-agent:** geen blokkades; alle bestaande API-routes en RPC's sluiten 1-op-1 aan.

- **[Open verzoek -> Mens (Live Launch Checklist)]**:
  1. Log in op `http://localhost:3030/login` met je Supabase-account om alle schermen (`/map`, `/shipments`, `/documents`, `/driver`, `/profile`) in zowel Donker als Licht thema door te klikken.
  2. Verifieer testtransporteur in Supabase SQL Editor: `update profiles set is_verified = true where email = '...';`
  3. Controleer `.nl` / `.eu` domein en verifieer `RESEND_FROM_EMAIL` domein in Resend.

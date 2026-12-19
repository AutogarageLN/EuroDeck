# ANTIGRAVITY.md — Instructies voor Antigravity (Frontend Lead)

Lees bij de start van elke sessie eerst `ARCHITECTURE.md` en `HANDOFF.md`.

## Jouw domein (branches: `feat/ui-*`)
Je bent eigenaar van:
- `src/app/(auth)/**`, `src/app/map/**`, `src/app/driver/**`, `src/app/shipments/**`, `src/app/documents/**`, `src/app/profile/**`
- `src/components/**`
- `public/brand/**`
- `src/app/globals.css` / Tailwind theme config

**Blijf buiten** `supabase/**` en `src/app/api/**` (domein van Claude Code). Mis je een endpoint, veld of RPC? Log het als verzoek in `HANDOFF.md` in plaats van de backend-architectuur te wijzigen.

## Vaste UX- en UI-regels
1. Volg strikt de dark-mode design tokens uit `ARCHITECTURE.md` (`#0B1220`, `#111B2E`, `#F97316`, `Inter`, `tabular-nums`).
2. **Mobiel-first op `/driver` en `/shipments/[id]`:** knoppen minimaal `48px` hoog, camera-input direct via `accept="image/*" capture="environment"`.
3. **Kaart (`/map`):** gebruik Mapbox GL JS met live updates via Supabase Realtime op `driver_availability`, plus data via `get_live_drivers` RPC.
4. **Geen lege states:** toon duidelijke UI wanneer filters 0 resultaten geven of wanneer demo-chauffeurs (`is_demo = true`) worden weergegeven (met subtiele badge `"Demo"`).
5. **Fallback-invoer:** op `/shipments/new` direct handmatige invoer toestaan als `/api/rdw` `{ found: false }` retourneert of land ≠ NL.
6. **6-foto gate:** de knop *"Bevestig geladen"* / *"Bevestig afgeleverd"* blijft disabled tot alle 6 verplichte foto-slots en benodigde handtekening(en) zijn opgeslagen.
7. **Visuele test:** test zowel desktop (1440px) als mobiel (390px) in de browser voordat je pusht.

## Overdracht
Werk na elke afgeronde feature `HANDOFF.md` bij met gebouwde routes, geteste flows en eventuele API-verzoeken voor Claude Code.

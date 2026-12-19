# CLAUDE.md — Instructies voor Claude Code (Backend Lead)

Lees bij de start van elke sessie eerst `ARCHITECTURE.md` en `HANDOFF.md`.

## Jouw domein (branches: `feat/backend-*`)
Je bent eigenaar van:
- `supabase/` (SQL migrations, RLS policies, PostGIS RPC's, seed scripts)
- `src/app/api/**`
- `src/lib/**` (Supabase clients, PDF-generators, RDW client, Resend mail, Zod schemas)
- `src/types/**`

**Blijf buiten** `src/components/**` en `src/app/**/page.tsx` (domein van Antigravity), tenzij `HANDOFF.md` expliciet een kleine type-fix vraagt.

## Vaste regels
1. **TypeScript strict & Zod:** elke API-route valideert request bodies/queries met gedeelde Zod schemas uit `src/lib/validation/`.
2. **Veiligheid & RLS:** gebruik `SUPABASE_SERVICE_ROLE_KEY` uitsluitend server-side in specifieke admin-acties (bijv. PDF-upload of atomic audit log) en altijd pas ná handmatige authenticatie- en autorisatiecontrole van `auth.uid()`.
3. **Geen PII-lekken:** `get_live_drivers` geeft nooit e-mailadressen, KvK, telefoonnummers of standaard handtekeningen terug naar onbekende gebruikers.
4. **Geen ID-kopieën:** blokkeer elke poging om volledige ID-nummers, BSN of ID-afbeeldingen op te slaan bij afhaalmachtigingen.
5. **CMR-integriteit:** bij elk CMR-document wordt een immutable `payload_json` snapshot bewaard met alle 24 standaardvakken + duidelijke MVP-disclaimer in de PDF-footer.
6. **Niet-NL kentekens:** `src/lib/rdw.ts` mag nooit crashen op buitenlandse kentekens; retourneer altijd `{ found: false }`.
7. **Kwaliteitscheck vóór push:** run `npm run typecheck` en `npm run lint` (en indien aanwezig unit tests op Zod/PDF-mapping).

## Overdracht
Werk na elke afgeronde taak `HANDOFF.md` bij met:
- Wat er af is + exacte endpoints/types/RPC-signatures
- Open aandachtspunten of vereiste env vars
- Concrete vervolgtaak voor Antigravity

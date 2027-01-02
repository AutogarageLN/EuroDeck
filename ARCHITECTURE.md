# EuroDeck — ARCHITECTURE.md

Enkele bron van waarheid (single source of truth) voor de MVP van EuroDeck: een B2B Europees autotransportplatform met live beschikbaarheidskaart, afhaalmachtigingen en digitale CMR-registratie.

## 1. Tech Stack
- **Framework:** Next.js (App Router, TypeScript strict)
- **Styling:** Tailwind CSS (donker cabin-theme, tokens uit Design System)
- **Database / Auth / Storage / Realtime:** Supabase (PostgreSQL + PostGIS)
- **Kaart & Geocoding:** Mapbox GL JS + Mapbox Geocoding API
- **PDF-generatie:** `@react-pdf/renderer` (of `pdf-lib` waar overlay op CMR-grid nauwkeuriger is)
- **E-mail:** Resend
- **Validatie:** Zod
- **Voertuigdata NL:** RDW Open Data API (Socrata JSON endpoint `https://opendata.rdw.nl/resource/m9d7-ebf2.json`)
- **Hosting:** Vercel

## 2. Design Tokens
- `--bg-canvas`: `#0B1220`
- `--bg-surface`: `#111B2E`
- `--bg-elevated`: `#1A2742`
- `--border-subtle`: `#263554`
- `--text-primary`: `#F8FAFC`
- `--text-secondary`: `#94A3B8`
- `--accent-primary`: `#F97316`
- `--accent-hover`: `#EA580C`
- `--status-available`: `#10B981`
- `--status-warning`: `#F59E0B`
- `--status-danger`: `#EF4444`
- `--pdf-bg`: `#FFFFFF`
- Font: `Inter` (`tabular-nums` voor kentekens, gewichten, VIN's en bedragen)
- Afgeronde hoeken: `10px` (`rounded-[10px]`) voor knoppen/inputs, `14px` voor kaarten
- Touch targets mobiel: minimaal `48px` hoog voor chauffeursknoppen

## 3. Mappenstructuur & Eigenaarschap
```text
/
├── supabase/                  # [Claude Code] migrations, seed.sql
├── src/
│   ├── app/
│   │   ├── api/               # [Claude Code] route handlers
│   │   ├── (auth)/login/      # [Antigravity]
│   │   ├── map/               # [Antigravity] live Europa-kaart
│   │   ├── driver/            # [Antigravity] mobiele PWA chauffeur-view
│   │   ├── shipments/         # [Antigravity] overzicht, /new, /[id]
│   │   ├── documents/         # [Antigravity] overzicht PDF's
│   │   └── profile/           # [Antigravity] bedrijfsgegevens + standaard handtekening
│   ├── components/            # [Antigravity] UI componenten, kaart, handtekening-canvas
│   ├── lib/
│   │   ├── supabase/          # [Claude Code] client.ts, server.ts, admin.ts, middleware.ts
│   │   ├── pdf/               # [Claude Code] cmr.ts, authorization.ts
│   │   ├── rdw.ts             # [Claude Code] RDW Open Data client + fallback types
│   │   ├── email.ts           # [Claude Code] Resend templates
│   │   └── validation/        # [Claude Code] Zod schemas (gedeeld contract)
│   └── types/
│       └── database.ts        # [Claude Code] TypeScript types synchroon met SQL schema
├── public/brand/              # SVG logo & favicon
├── ARCHITECTURE.md
├── CLAUDE.md
├── ANTIGRAVITY.md
└── HANDOFF.md
```

## 4. Database Schema (Supabase PostgreSQL + PostGIS)
Tabellen (volledige SQL in `supabase/migrations/0001_init.sql`):
- `profiles` (1-op-1 met `auth.users`, `role`: `dealer` | `transporter`)
- `driver_availability` (live GPS + optionele bestemming, vrije plekken, gewicht, lier, `expires_at`, `is_demo`)
- `shipments` (voertuig, adressen + `GEOGRAPHY(POINT, 4326)`, `pricing_mode`, `status`)
- `shipment_offers` (biedingen op ritten met `pricing_mode = 'bid'`)
- `shipment_photos` (6 verplichte slots + `extra_damage` per `phase`: `pickup` | `dropoff`)
- `transport_documents` (`authorization` | `cmr`, immutable `payload_json`, handtekening-paths, GPS/timestamps)

### PostGIS & Transactie RPC's
- `get_live_drivers(min_lat, min_lng, max_lat, max_lng, min_spots, min_weight_kg, require_winch)`
- `find_shipments_along_route(route_geojson, radius_meters)`
- `accept_fixed_shipment(p_shipment_id)`
- `accept_offer(p_offer_id)`
- `transition_shipment_status(p_shipment_id, p_new_status)`
- `search_locations(p_query, p_country, p_lat, p_lng, p_radius_m, p_type, p_limit)` (0005, compounds/locaties)
- `import_locations(p_items)` en `remember_location(...)` (0012, eigen adresboek)
- `get_open_shipments(p_shipment_id, p_limit)` (0008, open ritten zonder gevoelige velden)
- `get_open_dealers()` (0010, autobedrijven met open ritten per ophaalplaats, alleen voor geverifieerde transporteurs)
- `digital_cmr_enabled()` (0008, schakelaar; `false` = digitale CMR komt later)
- `replace_shipment_photo(p_photo_id, p_storage_path, p_note, p_lat, p_lng)` (0008)
- `get_feed_updates(p_limit, p_before_at, p_before_id)`, `get_feed_reminders()`, `get_feed_counts()`, `mark_feed_seen(p_seen_at)` (0014, feed per rol)
- `verify_authorization(p_token)` (0006, publiek: QR-check afhaalmachtiging)

Extra tabellen (Fase 4): `locations` (0005), `shipment_avisos` (0006). `shipment_notifications` (0007), `company_documents` (0011, alleen service role), `feed_seen` (0014, alleen via de feed-RPC's). Volledig API-contract Fase 4 en 5: zie `HANDOFF.md`.

## 5. Storage Buckets & Padconventie (alle 4 private)
- `shipment-photos`: `{shipment_id}/{phase}/{slot}_{uuid}.jpg`
- `signatures`: `{shipment_id}/{phase}_{doc_type}_{role}.png` (en `defaults/{user_id}.png`)
- `transport-docs`: `{shipment_id}/{doc_type}_{doc_number}.pdf`
- `company-docs`: `{user_id}/{uuid}.{pdf|jpg|png}` (0011, bewijs van inschrijving, geen policies: alleen via de server)

## 6. API Contract (`/src/app/api/**`)
Alle routes vereisen geldige Supabase-sessie (401 zonder sessie) en valideren input met Zod (400 bij ongeldige payload).
- `GET /api/rdw?plate=XX123Y`
  Returns: `{ found: boolean, plate, make, model, kerb_weight_kg, length_mm, fuel_type, first_registration }` (nooit 500 bij niet-gevonden kenteken; retourneer `{ found: false }`).
- `POST /api/documents/authorization`
  Body: `{ shipment_id, language: 'nl'|'de'|'en', truck_plate, driver_full_name, id_note?: string }`
  Let op: geen BSN of ID-scans accepteren/opslaan.
  Returns: `{ document_id, doc_number, signed_url }`
- `POST /api/documents/authorization/upload` (multipart: eigen volmacht als PDF, zie `HANDOFF.md` Fase 6)
- `POST /api/documents/cmr`
  Body: `{ shipment_id, language: 'nl'|'de'|'en', reservations_box18?: string, special_agreements_box19?: string }`
  Bouwt immutable `payload_json` met alle 24 CMR-vakken, genereert PDF, uploadt naar `transport-docs`.
  Returns: `{ document_id, doc_number, signed_url }`
- `POST /api/documents/cmr/sign`
  Body: `{ document_id, phase: 'pickup'|'dropoff', signer_role: 'sender'|'carrier'|'consignee', signer_name, signature_data_url, lat?, lng? }`
  Slaat handtekening-PNG op in `signatures`, regenereert definitieve PDF met ingebakken handtekeningen en timestamps.
  Returns: `{ document_id, signed_url, status }`
- `GET /api/documents/[id]/download`
  Controleert eigenaarschap/rol, retourneert 302 naar kortlevende Supabase signed URL (300s).
- `GET|POST /api/company/verification`, `/api/admin/companies/**`, `GET /api/cron/company-documents`: bedrijfscontrole, zie `HANDOFF.md`.
- `GET /api/feed`, `GET /api/feed/count`, `POST /api/feed/seen`: updates en herinneringen per rol, zie `HANDOFF.md`.
- `POST /api/shipments/[id]/email`
  Body: `{ document_id, recipients: string[] }`
  Verstuurt PDF-bijlage via Resend met duidelijke MVP-disclaimer.

## 7. Environment Variables (`.env.local` & Vercel — NOOIT committen)
```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN=
RESEND_API_KEY=
RESEND_FROM_EMAIL=noreply@<domein>
NEXT_PUBLIC_APP_URL=http://localhost:3040
ADMIN_EMAILS=
CRON_SECRET=
```

## 8. Buiten scope in MVP (niet bouwen!)
- Betalingen / Stripe / Mollie / factoring
- WhatsApp Business API
- Push notifications / native app-store builds
- Volledige ID-document uploads
- Accreditatie als officieel e-CMR-platform

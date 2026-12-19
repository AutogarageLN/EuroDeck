import { z } from "zod";

// ---------------------------------------------------------------------------
// Enums (spiegelen de Postgres-enums in 0001_init.sql)
// ---------------------------------------------------------------------------
export const userRoleSchema = z.enum(["dealer", "transporter"]);
export const trailerTypeSchema = z.enum(["single_deck", "double_deck", "open_multi", "enclosed"]);
export const shipmentStatusSchema = z.enum(["open", "matched", "loaded", "delivered", "cancelled"]);
export const pricingModeSchema = z.enum(["fixed", "bid"]);
export const offerStatusSchema = z.enum(["pending", "accepted", "rejected", "withdrawn"]);
export const photoPhaseSchema = z.enum(["pickup", "dropoff"]);
export const photoSlotSchema = z.enum([
  "front_left",
  "front_right",
  "rear_left",
  "rear_right",
  "dashboard_odometer",
  "existing_damage",
  "extra_damage",
]);
export const docTypeSchema = z.enum(["authorization", "cmr"]);
export const docLangSchema = z.enum(["nl", "de", "en"]);

// ---------------------------------------------------------------------------
// Basistypen
// ---------------------------------------------------------------------------
export const uuidSchema = z.uuid();
export const latitudeSchema = z.number().min(-90).max(90);
export const longitudeSchema = z.number().min(-180).max(180);

/** ISO 3166-1 alpha-2, bijv. "NL", "DE". Wordt naar hoofdletters omgezet. */
export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Gebruik een landcode van 2 letters, bijv. NL of DE");

/** Optionele tekst: lege string wordt `undefined`. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const requiredText = (max: number) => z.string().trim().min(1, "Verplicht veld").max(max);

/** ISO-8601 tijdstip met tijdzone, bijv. 2026-12-19T09:00:00Z of +01:00. */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

/** Kenteken: spaties en streepjes eruit, hoofdletters. "v-123-ab" → "V123AB". */
export function normalizePlate(input: string): string {
  return input.replace(/[\s\-.]/g, "").toUpperCase();
}

export const licensePlateSchema = z
  .string()
  .transform(normalizePlate)
  .pipe(z.string().regex(/^[A-Z0-9]{1,12}$/, "Ongeldig kenteken"));

/**
 * VIN: 17 tekens wordt aanbevolen maar is niet verplicht (oudere/import-voertuigen).
 * Alleen letters en cijfers, hoofdletters.
 */
export const vinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{5,17}$/, "VIN: 5 tot 17 letters/cijfers (17 aanbevolen)");

/** Bouwt EWKT voor een GEOGRAPHY(POINT, 4326)-kolom. Let op: lengtegraad eerst. */
export function toEwktPoint(lat: number, lng: number): string {
  return `SRID=4326;POINT(${lng} ${lat})`;
}

/** Alleen interne, relatieve paden toestaan als redirect-doel (open-redirect preventie). */
export function safeNextPath(next: string | null | undefined, fallback = "/map"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}

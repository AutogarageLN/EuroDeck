/**
 * RDW Open Data client (alleen Nederlandse kentekens).
 *
 * Datasets (Socrata JSON):
 * - Gekentekende voertuigen: https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=XX123Y
 * - Brandstof:               https://opendata.rdw.nl/resource/8ys7-d773.json?kenteken=XX123Y
 *
 * Regel (CLAUDE.md #6): deze module gooit NOOIT. Buitenlands kenteken, onbekend
 * kenteken, timeout of RDW-storing → `{ found: false }`.
 */
import { normalizePlate } from "@/lib/validation/common";

export const RDW_VEHICLES_URL = "https://opendata.rdw.nl/resource/m9d7-ebf2.json";
export const RDW_FUEL_URL = "https://opendata.rdw.nl/resource/8ys7-d773.json";

export type RdwFound = {
  found: true;
  plate: string;
  make: string;
  model: string;
  /** massa_ledig_voertuig (kg) */
  kerb_weight_kg: number | null;
  /** RDW levert lengte in cm; hier omgerekend naar mm */
  length_mm: number | null;
  fuel_type: string | null;
  /** ISO-datum YYYY-MM-DD van datum_eerste_toelating */
  first_registration: string | null;
};
export type RdwNotFound = { found: false; plate: string };
export type RdwResult = RdwFound | RdwNotFound;

type RdwVehicleRecord = {
  kenteken?: string;
  merk?: string;
  handelsbenaming?: string;
  massa_ledig_voertuig?: string;
  lengte?: string;
  datum_eerste_toelating?: string;
};
type RdwFuelRecord = { brandstof_omschrijving?: string; brandstof_volgnummer?: string };

export type RdwLookupOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  appToken?: string;
};

/** NL-kentekens zijn 6 tekens (letters/cijfers) na normalisatie. */
export function isPlausibleNlPlate(plate: string): boolean {
  return /^[A-Z0-9]{6}$/.test(plate) && /\d/.test(plate);
}

function toInt(v: string | undefined): number | null {
  if (v === undefined || v === "") return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "20150617" → "2015-06-17" */
export function parseRdwDate(v: string | undefined): string | null {
  if (!v || !/^\d{8}$/.test(v)) return null;
  return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
}

/** "VOLKSWAGEN" → "Volkswagen", "BMW" blijft "BMW" (≤3 tekens). */
function titleCase(v: string): string {
  return v
    .trim()
    .split(/\s+/)
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
}

async function getJson<T>(url: string, opts: Required<Pick<RdwLookupOptions, "fetchImpl" | "timeoutMs">> & RdwLookupOptions): Promise<T[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.appToken) headers["X-App-Token"] = opts.appToken;
    const res = await opts.fetchImpl(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as T[]) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupRdw(rawPlate: string, options: RdwLookupOptions = {}): Promise<RdwResult> {
  const plate = normalizePlate(rawPlate ?? "");
  if (!isPlausibleNlPlate(plate)) return { found: false, plate };

  const opts = {
    fetchImpl: options.fetchImpl ?? fetch,
    timeoutMs: options.timeoutMs ?? 5000,
    appToken: options.appToken ?? process.env.RDW_APP_TOKEN?.trim(),
  };
  const q = `?kenteken=${encodeURIComponent(plate)}`;

  const [vehicles, fuels] = await Promise.all([
    getJson<RdwVehicleRecord>(`${RDW_VEHICLES_URL}${q}`, opts),
    getJson<RdwFuelRecord>(`${RDW_FUEL_URL}${q}`, opts),
  ]);

  const v = vehicles?.[0];
  if (!v || !v.merk) return { found: false, plate };

  const lengthCm = toInt(v.lengte);
  const primaryFuel =
    fuels?.find((f) => f.brandstof_volgnummer === "1")?.brandstof_omschrijving ?? fuels?.[0]?.brandstof_omschrijving;

  return {
    found: true,
    plate,
    make: titleCase(v.merk),
    model: (v.handelsbenaming ?? "").trim(),
    kerb_weight_kg: toInt(v.massa_ledig_voertuig),
    length_mm: lengthCm === null ? null : lengthCm * 10,
    fuel_type: primaryFuel ? primaryFuel.trim() : null,
    first_registration: parseRdwDate(v.datum_eerste_toelating),
  };
}

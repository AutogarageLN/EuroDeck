/**
 * Vrije tekst → plaats of adres met kaartpunt, via Mapbox (draait in de browser).
 *
 * Bewaar `lat`/`lng` uit deze functies niet in het adresboek: Mapbox staat opslag alleen toe
 * met "permanent geocoding". Zoek een adres opnieuw op zodra het gekozen wordt.
 */
export type GeocodedPlace = {
  /** Volledige omschrijving voor de keuzelijst. */
  label: string;
  /** "Venlo, NL". Alleen dit mag naar `driver_availability`: dat label zien andere gebruikers op de kaart. */
  mapLabel: string;
  /** Straat + huisnummer, leeg als alleen een plaats gevonden is. */
  address: string;
  postal_code: string;
  city: string;
  country_code: string;
  lat: number;
  lng: number;
};

type MapboxFeature = {
  id: string;
  text: string;
  address?: string;
  place_name: string;
  center: [number, number];
  properties?: { short_code?: string };
  context?: { id?: string; text?: string; short_code?: string }[];
};

function toPlace(f: MapboxFeature): GeocodedPlace | null {
  const ctx = (type: string) => f.context?.find((c) => c.id?.startsWith(`${type}.`));
  const isType = (type: string) => f.id.startsWith(`${type}.`);
  const country_code = ctx("country")?.short_code?.slice(0, 2).toUpperCase() ?? "";
  // Een dorp is bij Mapbox een `locality` binnen een `place`.
  const city = isType("place") || isType("locality") ? f.text : (ctx("locality")?.text ?? ctx("place")?.text ?? "");
  if (!city || !/^[A-Z]{2}$/.test(country_code) || !f.center) return null;
  return {
    label: f.place_name,
    mapLabel: `${city}, ${country_code}`,
    address: isType("address") ? [f.text, f.address].filter(Boolean).join(" ") : "",
    postal_code: isType("postcode") ? f.text : (ctx("postcode")?.text ?? ""),
    city,
    country_code,
    lat: f.center[1],
    lng: f.center[0],
  };
}

async function query(text: string, token: string, params: Record<string, string>, signal?: AbortSignal): Promise<GeocodedPlace[]> {
  // Mapbox v5 leest `;` als scheiding tussen zoekopdrachten en accepteert maximaal 256 tekens.
  const q = text.replace(/;/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  if (q.length < 2) return [];
  const qs = new URLSearchParams({ types: "address,postcode,place,locality", language: "nl", ...params, access_token: token });
  const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?${qs}`, { signal });
  if (!res.ok) throw new Error(`geocoding_failed_${res.status}`);
  const body = (await res.json()) as { features?: MapboxFeature[] };
  return (body.features ?? []).map(toPlace).filter((p): p is GeocodedPlace => p !== null);
}

/** Suggesties tijdens het typen. Gooit een fout als Mapbox niet bereikbaar is. */
export function searchPlaces(text: string, token: string, signal?: AbortSignal): Promise<GeocodedPlace[]> {
  return query(text, token, { autocomplete: "true", limit: "6" }, signal);
}

/** Kaartpunt bij een adresboekregel of getypte tekst; `null` = niet gevonden. */
export async function geocodeAddress(
  input: string | { address?: string | null; postal_code?: string | null; city: string; country_code: string },
  token: string,
  signal?: AbortSignal,
): Promise<GeocodedPlace | null> {
  if (typeof input === "string") {
    const [first] = await query(input, token, { autocomplete: "false", limit: "1" }, signal);
    return first ?? null;
  }
  const text = [input.address, input.postal_code, input.city].filter(Boolean).join(", ");
  const [first] = await query(text, token, { autocomplete: "false", limit: "1", country: input.country_code.toLowerCase() }, signal);
  if (!first) return null;
  // De gebruiker heeft de plaats zelf opgegeven; laat Mapbox die niet hernoemen.
  return { ...first, city: input.city, mapLabel: `${input.city}, ${input.country_code}` };
}

/** Afronden op ongeveer 1 km voordat een punt openbaar op de kaart komt. */
export function roundForMap(p: { lat: number; lng: number }): { lat: number; lng: number } {
  return { lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100 };
}

/** Leest een GEOGRAPHY(POINT)-kolom zoals Supabase die teruggeeft (EWKB-hex) → `{ lat, lng }`. */
export function parseGeographyPoint(value: unknown): { lat: number; lng: number } | null {
  if (typeof value !== "string" || !/^([0-9a-f]{2}){21,25}$/i.test(value)) return null;
  const view = new DataView(Uint8Array.from(value.match(/../g)!, (h) => parseInt(h, 16)).buffer);
  const le = view.getUint8(0) === 1;
  const type = view.getUint32(1, le);
  if ((type & 0xff) !== 1) return null;
  const offset = type & 0x20000000 ? 9 : 5;
  if (view.byteLength < offset + 16) return null;
  return { lng: view.getFloat64(offset, le), lat: view.getFloat64(offset + 8, le) };
}

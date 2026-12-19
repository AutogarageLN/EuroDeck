import type { EuropeCity } from "./types";

export const EUROPE_CITIES: EuropeCity[] = [
  { label: "Amsterdam, NL", city: "Amsterdam", country: "NL", lat: 52.3676, lng: 4.9041 },
  { label: "Rotterdam, NL", city: "Rotterdam", country: "NL", lat: 51.9244, lng: 4.4777 },
  { label: "Utrecht, NL", city: "Utrecht", country: "NL", lat: 52.0907, lng: 5.1214 },
  { label: "Eindhoven, NL", city: "Eindhoven", country: "NL", lat: 51.4416, lng: 5.4697 },
  { label: "Breda, NL", city: "Breda", country: "NL", lat: 51.5719, lng: 4.7683 },
  { label: "Arnhem, NL", city: "Arnhem", country: "NL", lat: 51.9851, lng: 5.8987 },
  { label: "Zwolle, NL", city: "Zwolle", country: "NL", lat: 52.5168, lng: 6.0830 },
  { label: "Maastricht, NL", city: "Maastricht", country: "NL", lat: 50.8514, lng: 5.6910 },
  { label: "Venlo, NL", city: "Venlo", country: "NL", lat: 51.3704, lng: 6.1724 },
  { label: "Antwerpen, BE", city: "Antwerpen", country: "BE", lat: 51.2194, lng: 4.4025 },
  { label: "Brussel, BE", city: "Brussel", country: "BE", lat: 50.8503, lng: 4.3517 },
  { label: "Gent, BE", city: "Gent", country: "BE", lat: 51.0543, lng: 3.7174 },
  { label: "Düsseldorf, DE", city: "Düsseldorf", country: "DE", lat: 51.2277, lng: 6.7735 },
  { label: "Duisburg, DE", city: "Duisburg", country: "DE", lat: 51.4344, lng: 6.7623 },
  { label: "Keulen, DE", city: "Keulen", country: "DE", lat: 50.9375, lng: 6.9603 },
  { label: "Frankfurt, DE", city: "Frankfurt", country: "DE", lat: 50.1109, lng: 8.6821 },
  { label: "Hamburg, DE", city: "Hamburg", country: "DE", lat: 53.5511, lng: 9.9937 },
  { label: "Berlijn, DE", city: "Berlijn", country: "DE", lat: 52.5200, lng: 13.4050 },
  { label: "Stuttgart, DE", city: "Stuttgart", country: "DE", lat: 48.7758, lng: 9.1829 },
  { label: "München, DE", city: "München", country: "DE", lat: 48.1351, lng: 11.5820 },
  { label: "Parijs, FR", city: "Parijs", country: "FR", lat: 48.8566, lng: 2.3522 },
  { label: "Lyon, FR", city: "Lyon", country: "FR", lat: 45.7640, lng: 4.8357 },
  { label: "Lille, FR", city: "Lille", country: "FR", lat: 50.6292, lng: 3.0573 },
  { label: "Luxemburg, LU", city: "Luxemburg", country: "LU", lat: 49.6116, lng: 6.1296 },
  { label: "Milaan, IT", city: "Milaan", country: "IT", lat: 45.4642, lng: 9.1900 },
  { label: "Poznań, PL", city: "Poznań", country: "PL", lat: 52.4064, lng: 16.9252 },
  { label: "Warschau, PL", city: "Warschau", country: "PL", lat: 52.2297, lng: 21.0122 },
  { label: "Wenen, AT", city: "Wenen", country: "AT", lat: 48.2082, lng: 16.3738 },
  { label: "Zürich, CH", city: "Zürich", country: "CH", lat: 47.3769, lng: 8.5417 },
];

export function findNearestCity(lat: number, lng: number): EuropeCity {
  let closest = EUROPE_CITIES[0];
  let bestDist = Infinity;

  for (const city of EUROPE_CITIES) {
    const dLat = city.lat - lat;
    const dLng = city.lng - lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < bestDist) {
      bestDist = dist;
      closest = city;
    }
  }

  return closest;
}

export async function reverseGeocodeCity(
  lat: number,
  lng: number,
  mapboxToken: string | null
): Promise<string> {
  if (mapboxToken) {
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?types=place,locality&limit=1&access_token=${encodeURIComponent(
        mapboxToken
      )}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as {
          features?: Array<{
            text?: string;
            context?: Array<{ id?: string; short_code?: string }>;
          }>;
        };
        const feat = data.features?.[0];
        if (feat?.text) {
          const countryCtx = feat.context?.find((c) =>
            c.id?.startsWith("country")
          );
          const cc = countryCtx?.short_code?.toUpperCase() ?? "";
          return cc ? `${feat.text}, ${cc}` : feat.text;
        }
      }
    } catch {
      // Fall back to nearest European hub below
    }
  }

  const nearest = findNearestCity(lat, lng);
  return nearest.label;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const MONTHS_NL = [
  "jan",
  "feb",
  "mrt",
  "apr",
  "mei",
  "jun",
  "jul",
  "aug",
  "sep",
  "okt",
  "nov",
  "dec",
] as const;

/**
 * Formatteert een ISO-kalenderdatum ("2027-01-05") naar "5 jan" zonder tijdzoneverschuiving.
 */
export function formatShortCalendarDate(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS_NL[monthIdx]}`;
}

/**
 * Formatteert optionele vertrek- en aankomstdatum voor /map en DriverSlideOver,
 * bijv. "Vertrek 5 jan · Aankomst 7 jan". Geeft null terug als beide leeg zijn.
 */
export function formatTripDates(
  departureDate?: string | null,
  arrivalDate?: string | null
): string | null {
  const dep = formatShortCalendarDate(departureDate);
  const arr = formatShortCalendarDate(arrivalDate);
  if (dep && arr) return `Vertrek ${dep} · Aankomst ${arr}`;
  if (dep) return `Vertrek ${dep}`;
  if (arr) return `Aankomst ${arr}`;
  return null;
}

/**
 * Formatteert een ISO-timestamp (van availabilityExpiresAt) voor "Zichtbaar tot en met ...".
 */
export function formatVisibleUntilNl(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const month = MONTHS_NL[d.getMonth()] ?? "";
  const year = d.getFullYear();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day} ${month} ${year} (${pad(d.getHours())}:${pad(d.getMinutes())})`;
}

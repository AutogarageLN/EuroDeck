/**
 * Openingstijden van locaties (compounds/terminals) — pure helpers, geen I/O.
 *
 * Formaat (JSONB `locations.opening_hours`, lokale tijd in `timezone`):
 *   { "mon": [["07:30","12:00"],["12:30","16:30"]], ..., "sat": [], "sun": [] }
 * Ontbrekende dag = onbekend; lege lijst = gesloten.
 */
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type TimeRange = [string, string];
export type OpeningHours = Partial<Record<Weekday, TimeRange[]>>;

/** "07:30" → 450 */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((p) => Number.parseInt(p, 10));
  return h * 60 + m;
}

const SHORT_TO_DAY: Record<string, Weekday> = { Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat", Sun: "sun" };

/** Weekdag + minuten-na-middernacht van `date` in tijdzone `timeZone`. */
export function localDayAndMinutes(date: Date, timeZone: string): { day: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = SHORT_TO_DAY[get("weekday")] ?? "mon";
  return { day, minutes: Number.parseInt(get("hour"), 10) * 60 + Number.parseInt(get("minute"), 10) };
}

export type OpenState = "open" | "closed" | "unknown";

/** Is de locatie open op `date`? `unknown` als er voor die dag niets bekend is. */
export function openStateAt(hours: OpeningHours | null | undefined, timeZone: string, date: Date): OpenState {
  if (!hours) return "unknown";
  let local: { day: Weekday; minutes: number };
  try {
    local = localDayAndMinutes(date, timeZone);
  } catch {
    return "unknown"; // ongeldige tijdzone
  }
  const ranges = hours[local.day];
  if (ranges === undefined) return "unknown";
  return ranges.some(([from, to]) => local.minutes >= toMinutes(from) && local.minutes < toMinutes(to)) ? "open" : "closed";
}

export type AvisoTiming = {
  /** Uren tussen nu en de geplande ophaling (afgerond naar beneden). */
  lead_hours: number;
  /** Minimale termijn van de locatie, of null als onbekend. */
  required_hours: number | null;
  /** true als de termijn bekend is en niet gehaald wordt. */
  too_late: boolean;
  /** Open/gesloten op het geplande moment. */
  open_state: OpenState;
};

export function evaluateAvisoTiming(args: {
  now: Date;
  plannedPickupAt: Date;
  avisoHours: number | null | undefined;
  openingHours: OpeningHours | null | undefined;
  timeZone: string;
}): AvisoTiming {
  const leadMs = args.plannedPickupAt.getTime() - args.now.getTime();
  const lead_hours = Math.floor(leadMs / 3_600_000);
  const required_hours = args.avisoHours ?? null;
  return {
    lead_hours,
    required_hours,
    too_late: required_hours !== null && leadMs < required_hours * 3_600_000,
    open_state: openStateAt(args.openingHours, args.timeZone, args.plannedPickupAt),
  };
}

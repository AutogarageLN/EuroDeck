import { describe, expect, it } from "vitest";
import { evaluateAvisoTiming, localDayAndMinutes, openStateAt, type OpeningHours } from "@/lib/locations/opening-hours";
import { locationCreateSchema, locationSearchQuerySchema, openingHoursSchema } from "@/lib/validation/location";

const weekdays: OpeningHours = {
  mon: [["07:30", "12:00"], ["12:30", "16:30"]],
  tue: [["07:30", "16:30"]],
  wed: [["07:30", "16:30"]],
  thu: [["07:30", "16:30"]],
  fri: [["07:30", "15:00"]],
  sat: [],
};

describe("openingstijden", () => {
  it("rekent in de lokale tijdzone (ook rond zomertijd)", () => {
    // Maandag 21-12-2026 08:00 UTC = 09:00 Amsterdam
    expect(localDayAndMinutes(new Date("2026-12-21T08:00:00Z"), "Europe/Amsterdam")).toEqual({ day: "mon", minutes: 540 });
    // Zomer: 06:00 UTC = 08:00 lokaal
    expect(localDayAndMinutes(new Date("2026-07-06T06:00:00Z"), "Europe/Berlin")).toEqual({ day: "mon", minutes: 480 });
  });

  it("open, gesloten (pauze/zaterdag) en onbekend (zondag ontbreekt)", () => {
    const tz = "Europe/Amsterdam";
    expect(openStateAt(weekdays, tz, new Date("2026-12-21T08:00:00Z"))).toBe("open");
    expect(openStateAt(weekdays, tz, new Date("2026-12-21T11:15:00Z"))).toBe("closed"); // 12:15 pauze
    expect(openStateAt(weekdays, tz, new Date("2026-12-26T10:00:00Z"))).toBe("closed"); // zaterdag
    expect(openStateAt(weekdays, tz, new Date("2026-12-27T10:00:00Z"))).toBe("unknown"); // zondag
    expect(openStateAt(null, tz, new Date())).toBe("unknown");
    expect(openStateAt(weekdays, "Mars/Olympus", new Date())).toBe("unknown");
  });

  it("aviso-termijn: te laat vs. op tijd", () => {
    const now = new Date("2026-12-21T08:00:00Z");
    const t1 = evaluateAvisoTiming({ now, plannedPickupAt: new Date("2026-12-22T08:00:00Z"), avisoHours: 48, openingHours: weekdays, timeZone: "Europe/Amsterdam" });
    expect(t1).toEqual({ lead_hours: 24, required_hours: 48, too_late: true, open_state: "open" });
    const t2 = evaluateAvisoTiming({ now, plannedPickupAt: new Date("2026-12-23T08:00:00Z"), avisoHours: 48, openingHours: null, timeZone: "Europe/Amsterdam" });
    expect(t2.too_late).toBe(false);
    expect(t2.open_state).toBe("unknown");
    const t3 = evaluateAvisoTiming({ now, plannedPickupAt: new Date("2026-12-21T09:00:00Z"), avisoHours: null, openingHours: null, timeZone: "UTC" });
    expect(t3.too_late).toBe(false);
  });
});

describe("location schemas", () => {
  it("openingHoursSchema valideert tijden en volgorde", () => {
    expect(openingHoursSchema.safeParse(weekdays).success).toBe(true);
    expect(openingHoursSchema.safeParse({ mon: [["17:00", "08:00"]] }).success).toBe(false);
    expect(openingHoursSchema.safeParse({ mon: [["7:30", "16:00"]] }).success).toBe(false);
    expect(openingHoursSchema.safeParse({ maandag: [] }).success).toBe(false);
  });

  it("zoekquery: strings uit de URL worden getallen; lat zonder lng → fout", () => {
    const ok = locationSearchQuerySchema.parse({ q: "bremer", country: "de", lat: "53.5", lng: "8.6", radius_km: "100", limit: "10" });
    expect(ok).toMatchObject({ q: "bremer", country: "DE", lat: 53.5, lng: 8.6, radius_km: 100, limit: 10 });
    expect(locationSearchQuerySchema.parse({ q: "", country: "", lat: "" })).toEqual({});
    expect(locationSearchQuerySchema.safeParse({ lat: "53" }).success).toBe(false);
    expect(locationSearchQuerySchema.safeParse({ radius_km: "10" }).success).toBe(false);
  });

  it("eigen locatie: https-planning-url, geldige tijdzone, geen onbekende velden", () => {
    const base = { name: "Compound X", address: "Havenweg 1", city: "Moerdijk", country_code: "nl" };
    expect(locationCreateSchema.parse(base)).toMatchObject({ country_code: "NL", timezone: "Europe/Amsterdam", location_type: "compound" });
    expect(locationCreateSchema.safeParse({ ...base, planning_url: "http://x.nl" }).success).toBe(false);
    expect(locationCreateSchema.safeParse({ ...base, planning_url: "https://x.nl/plan" }).success).toBe(true);
    expect(locationCreateSchema.safeParse({ ...base, timezone: "Nowhere/Here" }).success).toBe(false);
    expect(locationCreateSchema.safeParse({ ...base, owner_id: "x" }).success).toBe(false);
    expect(locationCreateSchema.safeParse({ ...base, lat: 51.7 }).success).toBe(false);
  });
});

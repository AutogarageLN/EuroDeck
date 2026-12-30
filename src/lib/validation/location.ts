import { z } from "zod";
import { WEEKDAYS, toMinutes } from "@/lib/locations/opening-hours";
import { countryCodeSchema, latitudeSchema, longitudeSchema, optionalText, requiredText } from "./common";

export const locationTypeSchema = z.enum(["compound", "auction", "port_terminal", "dealer", "workshop", "other"]);

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Gebruik HH:MM");
const timeRange = z
  .tuple([hhmm, hhmm])
  .refine(([from, to]) => toMinutes(from) < toMinutes(to), { message: "Eindtijd moet na begintijd liggen" });

/** { mon: [["08:00","17:00"]], ..., sun: [] } — ontbrekende dag = onbekend. */
export const openingHoursSchema = z
  .object(Object.fromEntries(WEEKDAYS.map((d) => [d, z.array(timeRange).max(4).optional()])) as Record<
    (typeof WEEKDAYS)[number],
    z.ZodOptional<z.ZodArray<typeof timeRange>>
  >)
  .strict();

/** IANA-tijdzone die de runtime kent, bijv. Europe/Amsterdam. */
export const timeZoneSchema = z
  .string()
  .trim()
  .max(64)
  .refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat("en-GB", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: "Onbekende tijdzone (gebruik bijv. Europe/Amsterdam)" },
  );

const optionalNumber = <T extends z.ZodNumber>(s: T) =>
  z.preprocess((v) => (v === "" || v === undefined || v === null ? undefined : v), z.coerce.number().pipe(s).optional());

/** GET /api/locations?q=&country=&lat=&lng=&radius_km=&type=&limit= */
export const locationSearchQuerySchema = z
  .object({
    q: optionalText(100),
    country: z.preprocess((v) => (v === "" ? undefined : v), countryCodeSchema.optional()),
    lat: optionalNumber(latitudeSchema),
    lng: optionalNumber(longitudeSchema),
    radius_km: optionalNumber(z.number().min(1).max(1000)),
    type: z.preprocess((v) => (v === "" ? undefined : v), locationTypeSchema.optional()),
    limit: optionalNumber(z.number().int().min(1).max(50)),
  })
  .superRefine((v, ctx) => {
    if ((v.lat === undefined) !== (v.lng === undefined)) {
      ctx.addIssue({ code: "custom", path: ["lat"], message: "Geef lat én lng op" });
    }
    if (v.radius_km !== undefined && v.lat === undefined) {
      ctx.addIssue({ code: "custom", path: ["radius_km"], message: "radius_km vereist lat/lng" });
    }
  });
export type LocationSearchQuery = z.infer<typeof locationSearchQuerySchema>;

/** POST /api/locations — eigen (privé) locatie opslaan. */
export const locationCreateSchema = z
  .object({
    location_type: locationTypeSchema.default("compound"),
    name: requiredText(200),
    operator: optionalText(200),
    address: requiredText(300),
    postal_code: optionalText(20),
    city: requiredText(120),
    country_code: countryCodeSchema,
    lat: latitudeSchema.optional(),
    lng: longitudeSchema.optional(),
    timezone: timeZoneSchema.default("Europe/Amsterdam"),
    opening_hours: openingHoursSchema.optional(),
    aviso_hours: z.number().int().min(0).max(336).optional(),
    aviso_email: z.email().max(254).optional(),
    planning_url: z.url({ protocol: /^https$/ }).max(500).optional(),
    pickup_code_required: z.boolean().default(false),
    pickup_code_hint: optionalText(300),
    notes: optionalText(1000),
  })
  .strict()
  .superRefine((v, ctx) => {
    if ((v.lat === undefined) !== (v.lng === undefined)) {
      ctx.addIssue({ code: "custom", path: ["lat"], message: "Geef lat én lng op" });
    }
  });
export type LocationCreate = z.infer<typeof locationCreateSchema>;

/** Straat mag leeg zijn: een vertrekpunt kan alleen een plaats zijn. */
const addressBookFields = {
  name: optionalText(200),
  address: z.string().trim().max(300).default(""),
  postal_code: optionalText(20),
  city: requiredText(120),
  country_code: countryCodeSchema,
};

/** Naam in het adresboek als de gebruiker er geen opgeeft: "Havenweg 1, Moerdijk" of "Venlo". */
export function defaultLocationName(address: string, city: string): string {
  return [address, city].filter(Boolean).join(", ").slice(0, 200);
}

export const ADDRESS_IMPORT_MAX_ROWS = 1000;

/** Eén adres uit een import. Zonder naam wordt het adres de naam. */
export const addressImportEntrySchema = z
  .object({
    ...addressBookFields,
    notes: optionalText(1000),
    lat: latitudeSchema.optional(),
    lng: longitudeSchema.optional(),
  })
  .strict()
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), { path: ["lat"], message: "Geef lat én lng op" })
  .transform((v) => {
    const name = v.name && v.name.length >= 2 ? v.name : defaultLocationName(v.address, v.city);
    return { ...v, name: name.length >= 2 ? name : `${name} (${v.country_code})` };
  });
export type AddressImportEntry = z.output<typeof addressImportEntrySchema>;

/** POST /api/locations/import */
export const addressImportSchema = z
  .object({ entries: z.array(addressImportEntrySchema).min(1, "Geen adressen gevonden").max(ADDRESS_IMPORT_MAX_ROWS) })
  .strict();

/** POST /api/locations/remember: een net gebruikt adres. */
export const rememberLocationSchema = z.object(addressBookFields).strict();

/** GET /api/locations/own?limit=&offset= */
export const addressBookQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(1000),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

/** PATCH /api/locations/[id]: alleen meegestuurde velden wijzigen; "" of null wist postcode en notitie. */
export const locationUpdateSchema = z
  .object({
    name: z.string().trim().min(2, "Minimaal 2 tekens").max(200),
    address: z.string().trim().max(300),
    postal_code: z.string().trim().max(20).nullable().transform((v) => v || null),
    city: requiredText(120),
    country_code: countryCodeSchema,
    notes: z.string().trim().max(1000).nullable().transform((v) => v || null),
  })
  .partial()
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Geen wijzigingen" });

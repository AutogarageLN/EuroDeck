import { z } from "zod";
import { latitudeSchema, licensePlateSchema, longitudeSchema, optionalText, requiredText, trailerTypeSchema } from "./common";

/** Geldigheid van een kaart-pin: 12, 24 (standaard) of 48 uur. */
export const availabilityValidHoursSchema = z.union([z.literal(12), z.literal(24), z.literal(48)]).default(24);

export const availabilityUpsertSchema = z
  .object({
    current_label: requiredText(120),
    current_lat: latitudeSchema,
    current_lng: longitudeSchema,
    destination_label: optionalText(120),
    destination_lat: latitudeSchema.optional(),
    destination_lng: longitudeSchema.optional(),
    free_spots: z.number().int().min(1).max(12),
    max_weight_kg: z.number().int().min(500).max(40000),
    trailer_type: trailerTypeSchema.default("single_deck"),
    has_winch: z.boolean().default(false),
    truck_plate: licensePlateSchema.optional(),
    note: optionalText(500),
    valid_hours: availabilityValidHoursSchema,
    is_active: z.boolean().default(true),
  })
  .refine((v) => (v.destination_lat === undefined) === (v.destination_lng === undefined), {
    message: "Geef zowel destination_lat als destination_lng op, of geen van beide",
    path: ["destination_lat"],
  });
export type AvailabilityUpsert = z.infer<typeof availabilityUpsertSchema>;

export function expiresAtFromHours(hours: 12 | 24 | 48, now: Date = new Date()): string {
  return new Date(now.getTime() + hours * 3600_000).toISOString();
}

/** Filters van de kaart → argumenten voor RPC get_live_drivers. */
export const liveDriversQuerySchema = z.object({
  min_lat: latitudeSchema.default(34),
  min_lng: longitudeSchema.default(-12),
  max_lat: latitudeSchema.default(71),
  max_lng: longitudeSchema.default(40),
  min_spots: z.number().int().min(1).max(12).default(1),
  min_weight_kg: z.number().int().min(0).max(40000).default(0),
  require_winch: z.boolean().default(false),
});
export type LiveDriversQuery = z.infer<typeof liveDriversQuerySchema>;

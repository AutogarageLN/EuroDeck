import { z } from "zod";
import { REQUIRED_PHOTO_SLOTS } from "@/types/database";
import { latitudeSchema, longitudeSchema, optionalText, photoPhaseSchema, photoSlotSchema, uuidSchema } from "./common";

export { REQUIRED_PHOTO_SLOTS };

export const PHOTO_SLOT_LABELS_NL = {
  front_left: "Linksvoor (3/4 aanzicht)",
  front_right: "Rechtsvoor (3/4 aanzicht)",
  rear_left: "Linksachter (3/4 aanzicht)",
  rear_right: "Rechtsachter (3/4 aanzicht)",
  dashboard_odometer: "Dashboard / km-stand",
  existing_damage: "Schade/details (of 'geen zichtbare schade')",
  extra_damage: "Extra schadefoto",
} as const;

export const ALLOWED_PHOTO_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic"] as const;
export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

/** Metadata bij het aanvragen van een upload-URL en het registreren van een foto. */
export const photoUploadSchema = z.object({
  shipment_id: uuidSchema,
  phase: photoPhaseSchema,
  slot: photoSlotSchema,
  content_type: z.enum(ALLOWED_PHOTO_MIME).default("image/jpeg"),
  note: optionalText(500),
  lat: latitudeSchema.optional(),
  lng: longitudeSchema.optional(),
});
export type PhotoUpload = z.infer<typeof photoUploadSchema>;

/** Welke verplichte slots ontbreken nog? Handig voor de 6-foto gate in de UI. */
export function missingRequiredSlots(uploadedSlots: readonly string[]): string[] {
  const have = new Set(uploadedSlots);
  return REQUIRED_PHOTO_SLOTS.filter((s) => !have.has(s));
}

import { z } from "zod";
import { docLangSchema, isoDateTimeSchema, licensePlateSchema, optionalText } from "./common";

/**
 * POST /api/shipments/[id]/aviso
 * Zonder `recipients` gaat de aviso naar het aviso-adres van de gekoppelde locatie,
 * anders naar `shipments.pickup_contact_email`.
 * Chauffeur/kenteken vallen terug op de laatste (niet-ingetrokken) afhaalmachtiging.
 */
export const avisoRequestSchema = z
  .object({
    planned_pickup_at: isoDateTimeSchema,
    language: docLangSchema.default("nl"),
    recipients: z.array(z.email().max(254)).min(1).max(5).optional(),
    truck_plate: licensePlateSchema.optional(),
    driver_full_name: optionalText(200),
    note: optionalText(500),
    /** Toch versturen als de aviso-termijn niet gehaald wordt of de locatie dan dicht is. */
    force: z.boolean().default(false),
  })
  .strict();
export type AvisoRequest = z.infer<typeof avisoRequestSchema>;

export const verificationTokenParamsSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "Ongeldige verificatiecode"),
});

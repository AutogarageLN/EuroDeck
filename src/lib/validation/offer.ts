import { z } from "zod";
import { isoDateTimeSchema, optionalText, uuidSchema } from "./common";

export const offerCreateSchema = z.object({
  shipment_id: uuidSchema,
  price_eur: z.number().positive().max(100000),
  proposed_pickup_at: isoDateTimeSchema.optional(),
  message: optionalText(1000),
});
export type OfferCreate = z.infer<typeof offerCreateSchema>;

export const acceptOfferSchema = z.object({ offer_id: uuidSchema });
export const acceptFixedSchema = z.object({ shipment_id: uuidSchema });

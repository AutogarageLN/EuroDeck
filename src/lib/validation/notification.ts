import { z } from "zod";
import { uuidSchema } from "./common";

/** POST /api/shipments/[id]/notify — aanroepen direct nadat de actie in Supabase gelukt is. */
export const shipmentNotifySchema = z.discriminatedUnion("event", [
  z.object({ event: z.literal("offer_created"), offer_id: uuidSchema }).strict(),
  z.object({ event: z.literal("matched") }).strict(),
  z.object({ event: z.literal("loaded") }).strict(),
  z.object({ event: z.literal("delivered") }).strict(),
]);
export type ShipmentNotify = z.infer<typeof shipmentNotifySchema>;

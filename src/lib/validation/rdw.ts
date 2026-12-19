import { z } from "zod";
import { countryCodeSchema, normalizePlate } from "./common";

/** Query voor GET /api/rdw?plate=XX123Y[&country=NL] */
export const rdwQuerySchema = z.object({
  plate: z
    .string()
    .transform(normalizePlate)
    .pipe(z.string().min(1, "Kenteken is verplicht").max(12, "Kenteken is te lang")),
  country: countryCodeSchema.default("NL"),
});
export type RdwQuery = z.infer<typeof rdwQuerySchema>;

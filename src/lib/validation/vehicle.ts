import { z } from "zod";

/** Query voor GET /api/vehicles/catalog[?make=Volkswagen[&model=Golf]] */
export const vehicleCatalogQuerySchema = z
  .object({
    make: z.string().trim().min(1).max(80).optional(),
    model: z.string().trim().min(1).max(120).optional(),
  })
  .refine((v) => !v.model || v.make, { path: ["make"], message: "Kies eerst een merk" });
export type VehicleCatalogQuery = z.infer<typeof vehicleCatalogQuerySchema>;

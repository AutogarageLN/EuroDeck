import { z } from "zod";

/** GET /api/admin/transporters?status=&limit=&offset= */
export const adminTransportersQuerySchema = z
  .object({
    status: z.enum(["pending", "verified", "all"]).default("all"),
    limit: z.coerce.number().int().min(1).max(200).default(100),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();
export type AdminTransportersQuery = z.infer<typeof adminTransportersQuerySchema>;

/** POST /api/admin/transporters/[id]/verify */
export const adminVerifySchema = z.object({ verified: z.boolean() }).strict();
export type AdminVerify = z.infer<typeof adminVerifySchema>;

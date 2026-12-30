import { z } from "zod";
import { requiredText, userRoleSchema, uuidSchema } from "./common";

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

/** GET /api/admin/companies?status=&role=&limit=&offset= */
export const adminCompaniesQuerySchema = adminTransportersQuerySchema.extend({ role: userRoleSchema.optional() });

/**
 * POST /api/admin/companies/[id]/verify
 * - goedkeuren: `document_id` van het bekeken bewijsstuk, of bewust `without_document: true`
 * - afwijzen of intrekken: `reason`, die de gebruiker te zien krijgt
 */
export const adminCompanyVerifySchema = z.discriminatedUnion("verified", [
  z
    .object({ verified: z.literal(true), document_id: uuidSchema.optional(), without_document: z.literal(true).optional() })
    .strict()
    .refine((v) => (v.document_id === undefined) !== (v.without_document === undefined), "Geef document_id of without_document mee"),
  z.object({ verified: z.literal(false), document_id: uuidSchema.optional(), reason: requiredText(500) }).strict(),
]);
export type AdminCompanyVerify = z.infer<typeof adminCompanyVerifySchema>;

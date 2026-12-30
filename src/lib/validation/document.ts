import { z } from "zod";
import {
  docLangSchema,
  latitudeSchema,
  licensePlateSchema,
  longitudeSchema,
  optionalText,
  photoPhaseSchema,
  requiredText,
  uuidSchema,
} from "./common";

/**
 * AVG: `id_note` mag alleen iets zijn als "ID ter plaatse gecontroleerd" of de laatste
 * 4 tekens van een document. Volledige documentnummers en BSN's worden geweigerd:
 * - geen reeks van 5+ cijfers (BSN = 9 cijfers),
 * - geen woord van 6+ tekens dat letters én cijfers mengt (paspoort/rijbewijsnummer),
 * - het woord "BSN" met een nummer erbij.
 */
export function looksLikeFullIdNumber(text: string): boolean {
  if (/\d{5,}/.test(text.replace(/[\s.\-]/g, ""))) return true;
  if (/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b/i.test(text)) return true;
  if (/bsn/i.test(text) && /\d/.test(text)) return true;
  return false;
}

export const idNoteSchema = z
  .string()
  .trim()
  .max(80)
  .refine((v) => !looksLikeFullIdNumber(v), {
    message: "Sla geen volledige ID-nummers of BSN op; gebruik max. de laatste 4 tekens of 'ID ter plaatse gecontroleerd'",
  });

export const authorizationRequestSchema = z
  .object({
    shipment_id: uuidSchema,
    language: docLangSchema.default("nl"),
    truck_plate: licensePlateSchema,
    driver_full_name: requiredText(200),
    id_note: idNoteSchema.optional(),
  })
  .strict(); // onbekende velden (bijv. bsn, id_scan) → 400
export type AuthorizationRequest = z.infer<typeof authorizationRequestSchema>;

/** Max. bestandsgrootte van een geüploade volmacht (Vercel accepteert ca. 4,5 MB per request). */
export const MAX_AUTHORIZATION_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Lege formuliervelden tellen als niet ingevuld. */
const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/** Tekstvelden van POST /api/documents/authorization/upload (multipart, naast `file`). */
export const authorizationUploadSchema = z
  .object({
    shipment_id: uuidSchema,
    language: z.preprocess(emptyToUndefined, docLangSchema.default("nl")),
    truck_plate: z.preprocess(emptyToUndefined, licensePlateSchema.optional()),
    driver_full_name: z.preprocess(emptyToUndefined, requiredText(200).optional()),
    no_id_copy: z.literal("true", { error: "Bevestig dat het bestand geen kopie van een identiteitsbewijs of BSN bevat" }),
  })
  .strict(); // onbekende velden (bijv. bsn, id_scan) → 400
export type AuthorizationUpload = z.infer<typeof authorizationUploadSchema>;

export const cmrCreateSchema = z
  .object({
    shipment_id: uuidSchema,
    language: docLangSchema.default("nl"),
    reservations_box18: optionalText(2000),
    special_agreements_box19: optionalText(2000),
  })
  .strict();
export type CmrCreate = z.infer<typeof cmrCreateSchema>;

export const signerRoleSchema = z.enum(["sender", "carrier", "consignee"]);

/** Max ~400 KB base64 PNG uit het handtekening-canvas. */
const MAX_SIGNATURE_DATA_URL_LENGTH = 550_000;

export const cmrSignSchema = z
  .object({
    document_id: uuidSchema,
    phase: photoPhaseSchema,
    signer_role: signerRoleSchema,
    signer_name: requiredText(200),
    signature_data_url: z
      .string()
      .max(MAX_SIGNATURE_DATA_URL_LENGTH, "Handtekening is te groot")
      .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/, "Verwacht een PNG data-URL"),
    lat: latitudeSchema.optional(),
    lng: longitudeSchema.optional(),
  })
  .superRefine((v, ctx) => {
    const ok =
      (v.phase === "pickup" && (v.signer_role === "sender" || v.signer_role === "carrier")) ||
      (v.phase === "dropoff" && v.signer_role === "consignee");
    if (!ok) {
      ctx.addIssue({
        code: "custom",
        path: ["signer_role"],
        message: "pickup: sender of carrier; dropoff: consignee",
      });
    }
  });
export type CmrSign = z.infer<typeof cmrSignSchema>;

export const documentIdParamsSchema = z.object({ id: uuidSchema });

export const shipmentEmailSchema = z
  .object({
    document_id: uuidSchema,
    recipients: z.array(z.email().max(254)).min(1).max(5),
  })
  .strict();
export type ShipmentEmail = z.infer<typeof shipmentEmailSchema>;

export const CMR_DISCLAIMER_NL =
  "Digitaal gegenereerde CMR / overdrachtsregistratie met tijdstempel en foto-audittrail. EuroDeck is in de testfase geen geaccrediteerde e-CMR-dienstverlener; voer bij grenscontroles of niet-e-CMR-landen een geprint exemplaar mee.";


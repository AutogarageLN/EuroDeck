import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { loadShipmentForParticipant } from "@/lib/documents/access";
import { generateDocNumber } from "@/lib/documents/doc-number";
import { generateVerificationToken } from "@/lib/pdf/qr";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { BUCKETS, createSignedDownload, documentPath, uploadBytes } from "@/lib/storage";
import { authorizationUploadSchema, MAX_AUTHORIZATION_UPLOAD_BYTES } from "@/lib/validation/document";

export const runtime = "nodejs";

const tooLarge = () => apiError(413, "file_too_large", "Het bestand is groter dan 4 MB. Kies een kleinere PDF.");

/** Leesbare PDF zonder wachtwoord? De bestandsnaam en het MIME-type komen van de client en tellen niet. */
async function isReadablePdf(bytes: Uint8Array): Promise<boolean> {
  if (new TextDecoder("latin1").decode(bytes.subarray(0, 5)) !== "%PDF-") return false;
  try {
    return (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount() > 0;
  } catch {
    return false;
  }
}

/**
 * POST /api/documents/authorization/upload  (multipart/form-data)
 * Eigen (getekende) volmacht van de dealer bij een gematchte rit.
 * Velden: file (PDF, max 4 MB), shipment_id, no_id_copy="true", language?, truck_plate?, driver_full_name?
 * 201 → { document_id, doc_number, signed_url }
 * 400 ongeldig / invalid_pdf · 401 · 403 geen dealer van deze rit · 409 rit niet matched · 413 te groot
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;

  // Vóór het inlezen afkappen; marge voor de multipart-velden zelf.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_AUTHORIZATION_UPLOAD_BYTES + 64 * 1024) return tooLarge();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiError(400, "invalid_request", "Ongeldige upload: verwacht een formulier met een PDF-bestand.");
  }
  const { file, ...fields } = Object.fromEntries(form.entries());
  const parsed = authorizationUploadSchema.safeParse(fields);
  if (!parsed.success) {
    return apiError(400, "invalid_request", `Ongeldige invoer — ${parsed.error.issues[0]?.message ?? "controleer de velden"}`);
  }
  if (!(file instanceof File) || file.size === 0) return apiError(400, "invalid_request", "Kies een PDF-bestand.");
  if (file.size > MAX_AUTHORIZATION_UPLOAD_BYTES) return tooLarge();
  const body = parsed.data;

  const access = await loadShipmentForParticipant(ctx, body.shipment_id);
  if (!access) return notFoundOrForbidden("Rit");
  const { shipment } = access;
  if (access.role !== "dealer") {
    return apiError(403, "dealer_only", "Alleen de dealer (opdrachtgever) kan een volmacht uploaden.");
  }
  if (shipment.status !== "matched" || !shipment.transporter_id) {
    return apiError(409, "invalid_status", "Een volmacht uploaden kan alleen na een match en vóór het laden.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(await isReadablePdf(bytes))) {
    return apiError(400, "invalid_pdf", "Dit is geen leesbare PDF. Upload een PDF zonder wachtwoord.");
  }

  try {
    const admin = createSupabaseAdminClient();
    const docNumber = generateDocNumber("authorization");
    const path = documentPath({ shipmentId: shipment.id, docType: "authorization", docNumber });
    await uploadBytes(admin, BUCKETS.docs, path, bytes, "application/pdf");

    const { data: doc, error } = await admin
      .from("transport_documents")
      .insert({
        shipment_id: shipment.id,
        created_by: ctx.user.id,
        doc_type: "authorization",
        doc_number: docNumber,
        language: body.language,
        payload_json: { source: "uploaded" },
        pdf_storage_path: path,
        auth_truck_plate: body.truck_plate ?? null,
        auth_driver_full_name: body.driver_full_name ?? null,
        verification_token: generateVerificationToken(),
        source: "uploaded",
        original_filename: file.name.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200) || null,
      })
      .select("id, doc_number")
      .single();
    if (error || !doc) {
      await admin.storage.from(BUCKETS.docs).remove([path]);
      return serverError("authorization/upload: insert mislukt", error);
    }

    const signed_url = await createSignedDownload(ctx.supabase, BUCKETS.docs, path, { downloadFileName: `${docNumber}.pdf` });
    return NextResponse.json({ document_id: doc.id, doc_number: doc.doc_number, signed_url }, { status: 201 });
  } catch (err) {
    return serverError("authorization/upload", err);
  }
}

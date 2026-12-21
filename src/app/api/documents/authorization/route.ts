import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { loadParties, loadShipmentForParticipant } from "@/lib/documents/access";
import { authorizationVerifyUrl } from "@/lib/app-url";
import { generateDocNumber } from "@/lib/documents/doc-number";
import { buildAuthorizationPayload, renderAuthorizationPdf } from "@/lib/pdf/authorization";
import { generateVerificationToken } from "@/lib/pdf/qr";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { BUCKETS, createSignedDownload, documentPath, uploadBytes } from "@/lib/storage";
import { authorizationRequestSchema } from "@/lib/validation/document";
import { parseJsonBody } from "@/lib/validation/http";

export const runtime = "nodejs";

/**
 * POST /api/documents/authorization
 * Body: { shipment_id, language, truck_plate, driver_full_name, id_note? }  (strict: bsn/id_scan → 400)
 * 201 → { document_id, doc_number, signed_url, verification_url }
 * De PDF bevat een QR-code naar `verification_url` (/verify/<token>, zie GET /api/verify/[token]).
 * 401 geen sessie · 400 ongeldig · 403 geen dealer van deze rit · 409 rit niet in status matched
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;

  const parsed = await parseJsonBody(request, authorizationRequestSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const access = await loadShipmentForParticipant(ctx, body.shipment_id);
  if (!access) return notFoundOrForbidden("Rit");
  const { shipment } = access;
  if (access.role !== "dealer") {
    return apiError(403, "dealer_only", "Alleen de dealer (opdrachtgever) kan een afhaalmachtiging maken.");
  }
  if (shipment.status !== "matched" || !shipment.transporter_id) {
    return apiError(409, "invalid_status", "Een afhaalmachtiging kan alleen voor een gematchte rit vóór het laden.");
  }

  try {
    const { dealer, transporter } = await loadParties(ctx, shipment);
    if (!dealer) return serverError("authorization: dealerprofiel ontbreekt", shipment.dealer_id);

    // Standaard handtekening van de dealer zelf (storage-policy: eigen defaults/ leesbaar).
    let signaturePng: Uint8Array | null = null;
    if (dealer.default_signature_path) {
      const { data } = await ctx.supabase.storage.from(BUCKETS.signatures).download(dealer.default_signature_path);
      if (data) signaturePng = new Uint8Array(await data.arrayBuffer());
    }

    const now = new Date();
    const docNumber = generateDocNumber("authorization", now);
    const verificationToken = generateVerificationToken();
    const verificationUrl = authorizationVerifyUrl(verificationToken, new URL(request.url).origin);
    const payload = buildAuthorizationPayload({
      docNumber,
      language: body.language,
      now,
      shipment,
      dealer,
      transporter,
      truckPlate: body.truck_plate,
      driverFullName: body.driver_full_name,
      idNote: body.id_note || undefined,
      hasPrincipalSignature: Boolean(signaturePng),
      verificationUrl,
    });
    const pdf = await renderAuthorizationPdf(payload, signaturePng);

    const admin = createSupabaseAdminClient();
    const path = documentPath({ shipmentId: shipment.id, docType: "authorization", docNumber });
    await uploadBytes(admin, BUCKETS.docs, path, pdf, "application/pdf");

    const { data: doc, error } = await admin
      .from("transport_documents")
      .insert({
        shipment_id: shipment.id,
        created_by: ctx.user.id,
        doc_type: "authorization",
        doc_number: docNumber,
        language: body.language,
        payload_json: payload,
        pdf_storage_path: path,
        auth_truck_plate: body.truck_plate,
        auth_driver_full_name: body.driver_full_name,
        auth_id_note: body.id_note || null,
        verification_token: verificationToken,
      })
      .select("id, doc_number")
      .single();
    if (error || !doc) {
      await admin.storage.from(BUCKETS.docs).remove([path]);
      return serverError("authorization: insert mislukt", error);
    }

    const signed_url = await createSignedDownload(ctx.supabase, BUCKETS.docs, path, { downloadFileName: `${docNumber}.pdf` });
    return NextResponse.json(
      { document_id: doc.id, doc_number: doc.doc_number, signed_url, verification_url: verificationUrl },
      { status: 201 },
    );
  } catch (err) {
    return serverError("authorization", err);
  }
}

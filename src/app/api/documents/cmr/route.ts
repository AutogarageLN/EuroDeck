import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { loadParties, loadShipmentForParticipant } from "@/lib/documents/access";
import { digitalCmrUnavailable } from "@/lib/documents/cmr-feature";
import { renderAndStoreCmr } from "@/lib/documents/cmr-service";
import { generateDocNumber } from "@/lib/documents/doc-number";
import { buildCmrPayload } from "@/lib/pdf/cmr";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { BUCKETS, createSignedDownload, documentPath } from "@/lib/storage";
import { cmrCreateSchema } from "@/lib/validation/document";
import { parseJsonBody } from "@/lib/validation/http";

export const runtime = "nodejs";

/**
 * POST /api/documents/cmr
 * Body: { shipment_id, language, reservations_box18?, special_agreements_box19? }
 * Bouwt immutable payload_json (24 vakken), genereert PDF (+ foto-overzicht + disclaimer).
 * 201 → { document_id, doc_number, signed_url }
 * 403 geen deelnemer · 409 rit niet matched of er is al een (deels) ondertekende CMR
 * 409 cmr_coming_soon zolang de digitale CMR uit staat (digital_cmr_enabled(), migratie 0008).
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;

  const unavailable = await digitalCmrUnavailable(ctx);
  if (unavailable) return unavailable;

  const parsed = await parseJsonBody(request, cmrCreateSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const access = await loadShipmentForParticipant(ctx, body.shipment_id);
  if (!access) return notFoundOrForbidden("Rit");
  const { shipment } = access;
  if (shipment.status !== "matched" || !shipment.transporter_id) {
    return apiError(409, "invalid_status", "Een CMR kan alleen worden aangemaakt voor een gematchte rit vóór het laden.");
  }

  try {
    const { data: existing } = await ctx.supabase
      .from("transport_documents")
      .select("doc_type, doc_number, auth_truck_plate, pickup_sender_signature_path, pickup_carrier_signature_path, created_at")
      .eq("shipment_id", shipment.id)
      .order("created_at", { ascending: false });
    const docs = existing ?? [];
    if (docs.some((d) => d.doc_type === "cmr" && (d.pickup_sender_signature_path || d.pickup_carrier_signature_path))) {
      return apiError(409, "cmr_already_signed", "Er bestaat al een (deels) ondertekende CMR voor deze rit; die blijft ongewijzigd.");
    }
    const latestAuth = docs.find((d) => d.doc_type === "authorization") ?? null;

    const { dealer, transporter } = await loadParties(ctx, shipment);
    const now = new Date();
    const docNumber = generateDocNumber("cmr", now);
    const payload = buildCmrPayload({
      docNumber,
      language: body.language,
      now,
      shipment,
      dealer,
      transporter,
      reservationsBox18: body.reservations_box18,
      specialAgreementsBox19: body.special_agreements_box19,
      authorizationDocNumber: latestAuth?.doc_number ?? null,
      truckPlate: latestAuth?.auth_truck_plate ?? null,
    });

    const admin = createSupabaseAdminClient();
    const path = documentPath({ shipmentId: shipment.id, docType: "cmr", docNumber });
    const { data: doc, error } = await admin
      .from("transport_documents")
      .insert({
        shipment_id: shipment.id,
        created_by: ctx.user.id,
        doc_type: "cmr",
        doc_number: docNumber,
        language: body.language,
        payload_json: payload,
        pdf_storage_path: path,
        reservations_box18: body.reservations_box18 ?? null,
        special_agreements_box19: body.special_agreements_box19 ?? null,
      })
      .select("*")
      .single();
    if (error || !doc) return serverError("cmr: insert mislukt", error);

    try {
      await renderAndStoreCmr(admin, doc);
    } catch (err) {
      await admin.from("transport_documents").delete().eq("id", doc.id);
      return serverError("cmr: PDF genereren mislukt", err);
    }

    const signed_url = await createSignedDownload(ctx.supabase, BUCKETS.docs, path, { downloadFileName: `${docNumber}.pdf` });
    return NextResponse.json({ document_id: doc.id, doc_number: doc.doc_number, signed_url }, { status: 201 });
  } catch (err) {
    return serverError("cmr", err);
  }
}

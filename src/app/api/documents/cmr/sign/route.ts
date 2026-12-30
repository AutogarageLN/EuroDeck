import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { loadDocumentForParticipant } from "@/lib/documents/access";
import { digitalCmrUnavailable } from "@/lib/documents/cmr-feature";
import { renderAndStoreCmr } from "@/lib/documents/cmr-service";
import { cmrStatus } from "@/lib/pdf/cmr";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { BUCKETS, createSignedDownload, pngDataUrlToBytes, signaturePath, uploadBytes } from "@/lib/storage";
import { cmrSignSchema, type CmrSign } from "@/lib/validation/document";
import { parseJsonBody } from "@/lib/validation/http";
import type { TransportDocumentRow } from "@/types/database";

export const runtime = "nodejs";

type SignColumns = {
  name: "pickup_sender_name" | "pickup_carrier_name" | "dropoff_consignee_name";
  path: "pickup_sender_signature_path" | "pickup_carrier_signature_path" | "dropoff_consignee_signature_path";
};

const COLUMNS: Record<CmrSign["signer_role"], SignColumns> = {
  sender: { name: "pickup_sender_name", path: "pickup_sender_signature_path" },
  carrier: { name: "pickup_carrier_name", path: "pickup_carrier_signature_path" },
  consignee: { name: "dropoff_consignee_name", path: "dropoff_consignee_signature_path" },
};

/**
 * POST /api/documents/cmr/sign
 * Body: { document_id, phase, signer_role, signer_name, signature_data_url, lat?, lng? }
 *   pickup → sender | carrier (rit moet 'matched' zijn), dropoff → consignee (rit 'loaded', pickup compleet).
 * Een handtekening is onveranderlijk: tweede poging voor dezelfde rol → 409.
 * 200 → { document_id, signed_url, status: 'draft'|'pickup_partially_signed'|'pickup_signed'|'completed' }
 * 409 cmr_coming_soon zolang de digitale CMR uit staat (digital_cmr_enabled(), migratie 0008).
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;

  const unavailable = await digitalCmrUnavailable(ctx);
  if (unavailable) return unavailable;

  const parsed = await parseJsonBody(request, cmrSignSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  let png: Uint8Array;
  try {
    png = pngDataUrlToBytes(body.signature_data_url);
  } catch {
    return apiError(400, "invalid_signature", "De handtekening is geen geldige PNG-afbeelding.");
  }

  const access = await loadDocumentForParticipant(ctx, body.document_id);
  if (!access) return notFoundOrForbidden("Document");
  const { document: doc, shipment } = access;
  if (doc.doc_type !== "cmr") return apiError(400, "not_a_cmr", "Alleen een CMR kan worden ondertekend.");

  // transition_shipment_status kijkt naar de nieuwste CMR → alleen die mag getekend worden.
  const { data: latest } = await ctx.supabase
    .from("transport_documents")
    .select("id")
    .eq("shipment_id", shipment.id)
    .eq("doc_type", "cmr")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest?.id !== doc.id) {
    return apiError(409, "superseded", "Deze CMR is vervangen door een nieuwere versie; onderteken de nieuwste CMR.");
  }

  if (body.phase === "pickup" && shipment.status !== "matched") {
    return apiError(409, "invalid_status", "Laad-handtekeningen kunnen alleen worden gezet vóórdat de rit als geladen is gemarkeerd.");
  }
  if (body.phase === "dropoff") {
    if (shipment.status !== "loaded") {
      return apiError(409, "invalid_status", "De geadresseerde tekent pas bij aflevering (rit moet status 'loaded' hebben).");
    }
    if (!doc.pickup_sender_signature_path || !doc.pickup_carrier_signature_path) {
      return apiError(409, "pickup_incomplete", "Afzender en vervoerder moeten eerst tekenen bij het laden.");
    }
  }

  const cols = COLUMNS[body.signer_role];
  if (doc[cols.path]) {
    return apiError(409, "already_signed", "Deze handtekening is al gezet en kan niet worden overschreven.");
  }

  const admin = createSupabaseAdminClient();
  const sigPath = signaturePath({ shipmentId: shipment.id, phase: body.phase, docType: "cmr", role: body.signer_role });
  const now = new Date().toISOString();
  const update: Partial<TransportDocumentRow> = { [cols.name]: body.signer_name, [cols.path]: sigPath };
  if (body.phase === "pickup") {
    update.pickup_signed_at = now;
    if (body.lat != null && body.lng != null) Object.assign(update, { pickup_lat: body.lat, pickup_lng: body.lng });
  } else {
    update.dropoff_signed_at = now;
    if (body.lat != null && body.lng != null) Object.assign(update, { dropoff_lat: body.lat, dropoff_lng: body.lng });
  }

  try {
    // Eerst atomisch "claimen" (alleen als de kolom nog leeg is) → geen dubbele/overschreven handtekening.
    const { data: claimed, error: claimErr } = await admin
      .from("transport_documents")
      .update(update)
      .eq("id", doc.id)
      .is(cols.path, null)
      .select("*")
      .maybeSingle();
    if (claimErr) return serverError("cmr/sign: update mislukt", claimErr);
    if (!claimed) return apiError(409, "already_signed", "Deze handtekening is zojuist al gezet.");

    try {
      await uploadBytes(admin, BUCKETS.signatures, sigPath, png, "image/png", { upsert: true });
    } catch (err) {
      const revert: Partial<TransportDocumentRow> = { [cols.name]: null, [cols.path]: null };
      await admin.from("transport_documents").update(revert).eq("id", doc.id);
      return serverError("cmr/sign: upload handtekening mislukt", err);
    }

    const pdfPath = await renderAndStoreCmr(admin, claimed);
    if (claimed.pdf_storage_path !== pdfPath) {
      await admin.from("transport_documents").update({ pdf_storage_path: pdfPath }).eq("id", doc.id);
    }

    const signed_url = await createSignedDownload(ctx.supabase, BUCKETS.docs, pdfPath, {
      downloadFileName: `${claimed.doc_number}.pdf`,
    });
    return NextResponse.json({ document_id: doc.id, signed_url, status: cmrStatus(claimed) });
  } catch (err) {
    return serverError("cmr/sign", err);
  }
}

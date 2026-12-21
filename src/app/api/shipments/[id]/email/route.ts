import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { loadDocumentForParticipant, loadParties } from "@/lib/documents/access";
import { buildDocumentEmail, isEmailConfigured, sendEmail } from "@/lib/email";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { BUCKETS } from "@/lib/storage";
import { uuidSchema } from "@/lib/validation/common";
import { shipmentEmailSchema } from "@/lib/validation/document";
import { parseJsonBody } from "@/lib/validation/http";

export const runtime = "nodejs";

/**
 * POST /api/shipments/[id]/email
 * Body: { document_id, recipients: string[] (1-5) }
 * Verstuurt de PDF als bijlage via Resend met MVP-disclaimer; reply-to = e-mail van de afzender.
 * 200 → { ok: true, email_id, emailed_to }
 * 403 geen deelnemer of document hoort niet bij deze rit · 409 geen PDF · 502 Resend-fout · 503 Resend niet geconfigureerd
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;

  const shipmentId = uuidSchema.safeParse((await params).id);
  if (!shipmentId.success) return apiError(400, "invalid_request", "Ongeldig rit-ID.");

  const parsed = await parseJsonBody(request, shipmentEmailSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  if (!isEmailConfigured()) {
    return apiError(503, "email_not_configured", "E-mail is nog niet geconfigureerd (RESEND_API_KEY / RESEND_FROM_EMAIL).");
  }

  const access = await loadDocumentForParticipant(ctx, body.document_id);
  if (!access || access.document.shipment_id !== shipmentId.data) return notFoundOrForbidden("Document");
  const { document: doc, shipment } = access;
  if (!doc.pdf_storage_path) return apiError(409, "pdf_missing", "Voor dit document is nog geen PDF beschikbaar.");

  try {
    const { data: file, error: dlErr } = await ctx.supabase.storage.from(BUCKETS.docs).download(doc.pdf_storage_path);
    if (dlErr || !file) return serverError("email: PDF downloaden mislukt", dlErr);
    const pdf = new Uint8Array(await file.arrayBuffer());

    const parties = await loadParties(ctx, shipment);
    const me = access.role === "dealer" ? parties.dealer : parties.transporter;
    const recipients = [...new Set(body.recipients.map((r) => r.trim().toLowerCase()))];

    const mail = buildDocumentEmail({
      docType: doc.doc_type,
      docNumber: doc.doc_number,
      language: doc.language,
      referenceCode: shipment.reference_code,
      senderCompany: me?.company_name || "EuroDeck",
    });
    const result = await sendEmail({
      to: recipients,
      ...mail,
      attachment: { filename: `${doc.doc_number}.pdf`, content: pdf },
      replyTo: ctx.user.email ?? null,
    });
    if (!result.ok) {
      console.error("[api] email: Resend-fout", result.status, result.message);
      return apiError(502, "email_failed", "Versturen via Resend mislukt. Controleer het afzenderdomein en probeer opnieuw.");
    }

    const emailed_to = [...new Set([...(doc.emailed_to ?? []), ...recipients])];
    const admin = createSupabaseAdminClient();
    const { error: updErr } = await admin.from("transport_documents").update({ emailed_to }).eq("id", doc.id);
    if (updErr) console.error("[api] email: emailed_to bijwerken mislukt", updErr);

    return NextResponse.json({ ok: true, email_id: result.id, emailed_to });
  } catch (err) {
    return serverError("email", err);
  }
}

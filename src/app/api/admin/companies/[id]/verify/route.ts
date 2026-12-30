import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { latestCompanyDocument } from "@/lib/company/documents";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { adminCompanyVerifySchema } from "@/lib/validation/admin";
import { uuidSchema } from "@/lib/validation/common";
import { parseJsonBody } from "@/lib/validation/http";

/**
 * POST /api/admin/companies/[id]/verify
 * Body: { verified: true, document_id } | { verified: true, without_document: true } | { verified: false, reason, document_id? }
 * 200 → { id, is_verified }
 * 400 ongeldig · 401 · 403 admin_only | not_found_or_forbidden · 409 document_changed (intussen vervangen of al beoordeeld)
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return apiError(400, "invalid_request", "Ongeldig bedrijfs-ID.");
  const parsed = await parseJsonBody(request, adminCompanyVerifySchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  try {
    const admin = createSupabaseAdminClient();
    const { data: found, error } = await admin.rpc("review_company", {
      p_user_id: id.data,
      p_verified: body.verified,
      p_reviewer: auth.ctx.user.id,
      p_document_id: body.document_id ?? null,
      p_reason: body.verified ? null : body.reason,
    });
    if (error?.message.includes("document_changed")) {
      return apiError(409, "document_changed", "Dit bewijsstuk is intussen vervangen of al beoordeeld. Ververs de lijst en bekijk het opnieuw.");
    }
    if (error) return serverError("admin: company verify", error);
    if (!found) return notFoundOrForbidden("Bedrijf");
    if (!body.verified) {
      // review_company bewaart de reden alleen bij een openstaand stuk. Bij intrekken is dat er niet:
      // leg de afwijzing dan apart vast, zonder bestand, zodat het bedrijf de reden ziet.
      const latest = await latestCompanyDocument(admin, id.data);
      if (latest?.status !== "rejected" || latest.rejection_reason !== body.reason) {
        const { error: reasonError } = await admin.from("company_documents").insert({
          user_id: id.data,
          content_type: "application/pdf",
          status: "rejected",
          rejection_reason: body.reason,
          reviewed_by: auth.ctx.user.id,
          reviewed_at: new Date().toISOString(),
        });
        if (reasonError) return serverError("admin: company verify, reden opslaan", reasonError);
      }
    }
    console.info(`[admin] ${auth.ctx.user.id} zet is_verified=${body.verified} voor ${id.data}${body.document_id ? "" : " (zonder document)"}`);
    return NextResponse.json({ id: id.data, is_verified: body.verified });
  } catch (err) {
    return serverError("admin: company verify", err);
  }
}

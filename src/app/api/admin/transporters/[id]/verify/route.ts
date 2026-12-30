import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { adminVerifySchema } from "@/lib/validation/admin";
import { uuidSchema } from "@/lib/validation/common";
import { parseJsonBody } from "@/lib/validation/http";

/**
 * Verouderd: gebruik POST /api/admin/companies/[id]/verify. Weghalen zodra /admin daarop over is.
 *
 * POST /api/admin/transporters/[id]/verify   Body: { verified: boolean }
 * 200 → { id, is_verified } (idempotent)
 * 400 ongeldig · 401 geen sessie · 403 admin_only | not_found_or_forbidden (onbekend of geen transporteur)
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return apiError(400, "invalid_request", "Ongeldig transporteur-ID.");
  const parsed = await parseJsonBody(request, adminVerifySchema);
  if (!parsed.ok) return parsed.response;

  try {
    const admin = createSupabaseAdminClient();
    const { data: profile, error: readError } = await admin
      .from("profiles")
      .select("id")
      .eq("id", id.data)
      .eq("role", "transporter")
      .maybeSingle();
    if (readError) return serverError("admin: verify", readError);
    if (!profile) return notFoundOrForbidden("Transporteur");
    // Via dezelfde functie als /api/admin/companies, zodat een openstaand bewijsstuk mee beslist wordt.
    const { error } = await admin.rpc("review_company", {
      p_user_id: id.data,
      p_verified: parsed.data.verified,
      p_reviewer: auth.ctx.user.id,
    });
    if (error) return serverError("admin: verify", error);
    console.info(`[admin] ${auth.ctx.user.id} zet is_verified=${parsed.data.verified} voor ${id.data}`);
    return NextResponse.json({ id: id.data, is_verified: parsed.data.verified });
  } catch (err) {
    return serverError("admin: verify", err);
  }
}

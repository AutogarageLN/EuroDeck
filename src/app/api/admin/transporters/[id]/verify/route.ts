import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { adminVerifySchema } from "@/lib/validation/admin";
import { uuidSchema } from "@/lib/validation/common";
import { parseJsonBody } from "@/lib/validation/http";

/**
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
    const { data, error } = await createSupabaseAdminClient()
      .from("profiles")
      .update({ is_verified: parsed.data.verified })
      .eq("id", id.data)
      .eq("role", "transporter")
      .select("id, is_verified")
      .maybeSingle();
    if (error) return serverError("admin: verify", error);
    if (!data) return notFoundOrForbidden("Transporteur");
    console.info(`[admin] ${auth.ctx.user.id} zet is_verified=${data.is_verified} voor ${data.id}`);
    return NextResponse.json(data);
  } catch (err) {
    return serverError("admin: verify", err);
  }
}

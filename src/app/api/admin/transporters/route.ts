import { NextResponse, type NextRequest } from "next/server";
import { serverError } from "@/lib/api/respond";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { adminTransportersQuerySchema } from "@/lib/validation/admin";
import { parseSearchParams } from "@/lib/validation/http";

/**
 * GET /api/admin/transporters?status=pending|verified|all&limit=100&offset=0
 * 200 → { transporters: AdminTransporter[], total } (niet-geverifieerd eerst, dan nieuwste eerst)
 * 400 ongeldige query · 401 geen sessie · 403 admin_only
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = parseSearchParams(request.nextUrl.searchParams, adminTransportersQuerySchema);
  if (!parsed.ok) return parsed.response;
  const { status, limit, offset } = parsed.data;

  try {
    let query = createSupabaseAdminClient()
      .from("profiles")
      .select("id, company_name, contact_name, email, phone, kvk_number, vat_number, city, country_code, is_verified, created_at", {
        count: "exact",
      })
      .eq("role", "transporter");
    if (status !== "all") query = query.eq("is_verified", status === "verified");
    const { data, error, count } = await query
      .order("is_verified", { ascending: true })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + limit - 1);
    if (error) return serverError("admin: transporters", error);
    return NextResponse.json({ transporters: data ?? [], total: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("admin: transporters", err);
  }
}

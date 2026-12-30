import { NextResponse, type NextRequest } from "next/server";
import { serverError } from "@/lib/api/respond";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { adminCompaniesQuerySchema } from "@/lib/validation/admin";
import { parseSearchParams } from "@/lib/validation/http";
import type { AdminCompany } from "@/types/database";

/**
 * GET /api/admin/companies?status=pending|verified|all&role=dealer|transporter&limit=100&offset=0
 * 200 → { companies: AdminCompany[], total } (niet-goedgekeurd eerst, dan nieuwste eerst)
 * 400 ongeldige query · 401 geen sessie · 403 admin_only
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = parseSearchParams(request.nextUrl.searchParams, adminCompaniesQuerySchema);
  if (!parsed.ok) return parsed.response;
  const { status, role, limit, offset } = parsed.data;

  try {
    const admin = createSupabaseAdminClient();
    let query = admin
      .from("profiles")
      .select("id, role, company_name, contact_name, email, phone, kvk_number, vat_number, city, country_code, is_verified, created_at", {
        count: "exact",
      });
    if (status !== "all") query = query.eq("is_verified", status === "verified");
    if (role) query = query.eq("role", role);
    const { data, error, count } = await query
      .order("is_verified", { ascending: true })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + limit - 1);
    if (error) return serverError("admin: companies", error);

    const { data: docs, error: docsError } = await admin
      .from("company_documents")
      .select("*")
      .in("user_id", (data ?? []).map((p) => p.id))
      .order("created_at", { ascending: true });
    if (docsError) return serverError("admin: companies", docsError);
    const latest = new Map((docs ?? []).map((d) => [d.user_id, d])); // oplopend, dus de nieuwste wint

    const companies: AdminCompany[] = (data ?? []).map((p) => {
      const d = latest.get(p.id);
      return {
        ...p,
        document: d
          ? {
              id: d.id,
              original_filename: d.original_filename,
              content_type: d.content_type,
              status: d.status,
              rejection_reason: d.rejection_reason,
              reviewed_at: d.reviewed_at,
              created_at: d.created_at,
              file_available: d.storage_path !== null,
            }
          : null,
      };
    });
    return NextResponse.json({ companies, total: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("admin: companies", err);
  }
}

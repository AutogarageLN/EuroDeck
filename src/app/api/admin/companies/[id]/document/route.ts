import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { latestCompanyDocument } from "@/lib/company/documents";
import { BUCKETS, createSignedDownload } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { uuidSchema } from "@/lib/validation/common";

/**
 * GET /api/admin/companies/[id]/document
 * 302 → het nieuwste bewijsstuk, via een link die 60 seconden geldig is.
 * 400 · 401 · 403 admin_only · 404 geen bestand (nooit geüpload of na de bewaartermijn verwijderd)
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return apiError(400, "invalid_request", "Ongeldig bedrijfs-ID.");

  try {
    const admin = createSupabaseAdminClient();
    const doc = await latestCompanyDocument(admin, id.data);
    if (!doc?.storage_path) return apiError(404, "not_found", "Er is geen bewijsstuk (meer) beschikbaar.");
    const url = await createSignedDownload(admin, BUCKETS.company, doc.storage_path, { expiresIn: 60 });
    console.info(`[admin] ${auth.ctx.user.id} opent bewijsstuk ${doc.id} van ${id.data}`);
    const res = NextResponse.redirect(url, 302);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  } catch (err) {
    return serverError("admin: company document", err);
  }
}

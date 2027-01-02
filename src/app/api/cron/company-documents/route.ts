import { NextResponse } from "next/server";
import { isCron } from "@/lib/api/cron";
import { apiError, serverError } from "@/lib/api/respond";
import { purgeReviewedDocuments, purgeUnreviewedDocuments } from "@/lib/company/documents";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/**
 * GET /api/cron/company-documents (dagelijks, zie vercel.json)
 * Verwijdert bewijsstukken na de bewaartermijn, ook als ze nooit beoordeeld zijn. 200 → { deleted } · 401
 */
export async function GET(request: Request) {
  if (!isCron(request)) return apiError(401, "unauthorized", "Geen toegang.");
  try {
    const admin = createSupabaseAdminClient();
    const reviewed = await purgeReviewedDocuments(admin);
    const unreviewed = await purgeUnreviewedDocuments(admin);
    return NextResponse.json({ deleted: reviewed + unreviewed });
  } catch (err) {
    return serverError("cron: company documents", err);
  }
}

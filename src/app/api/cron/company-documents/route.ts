import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { purgeReviewedDocuments } from "@/lib/company/documents";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/** Vercel Cron stuurt `Authorization: Bearer $CRON_SECRET`. Zonder CRON_SECRET is de route dicht. */
function isCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * GET /api/cron/company-documents (dagelijks, zie vercel.json)
 * Verwijdert beoordeelde bewijsstukken na de bewaartermijn. 200 → { deleted } · 401
 */
export async function GET(request: Request) {
  if (!isCron(request)) return apiError(401, "unauthorized", "Geen toegang.");
  try {
    return NextResponse.json({ deleted: await purgeReviewedDocuments(createSupabaseAdminClient()) });
  } catch (err) {
    return serverError("cron: company documents", err);
  }
}

import { NextResponse } from "next/server";
import { isCron } from "@/lib/api/cron";
import { apiError, serverError } from "@/lib/api/respond";
import { purgeExpiredAvailability, purgeExpiredShipments } from "@/lib/retention";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * GET /api/cron/retention (dagelijks, zie vercel.json)
 * Verwijdert verlopen beschikbaarheid en ritten volgens de privacyverklaring.
 * 200 → { availability, shipments } · 401 · 500 zolang migratie 0015 niet is gedraaid
 */
export async function GET(request: Request) {
  if (!isCron(request)) return apiError(401, "unauthorized", "Geen toegang.");
  try {
    const admin = createSupabaseAdminClient();
    const availability = await purgeExpiredAvailability(admin);
    const shipments = await purgeExpiredShipments(admin);
    return NextResponse.json({ availability, shipments });
  } catch (err) {
    return serverError("cron: retention", err);
  }
}

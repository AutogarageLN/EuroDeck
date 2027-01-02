import { NextResponse } from "next/server";
import { serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";

/** GET /api/feed/count — voor het bolletje in het menu. 200 → { new_updates, reminders } · 401 */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.ctx.supabase.rpc("get_feed_counts");
  if (error || !data?.[0]) return serverError("feed: count", error);
  return NextResponse.json(data[0], { headers: { "Cache-Control": "private, no-store" } });
}

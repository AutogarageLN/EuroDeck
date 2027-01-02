import { NextResponse, type NextRequest } from "next/server";
import { serverError } from "@/lib/api/respond";
import { toFeedItem, toFeedReminder } from "@/lib/feed";
import { getOwnProfile, requireUser } from "@/lib/supabase/auth";
import { feedQuerySchema } from "@/lib/validation/feed";
import { parseSearchParams } from "@/lib/validation/http";

/**
 * GET /api/feed?limit=30&cursor= — updates (nieuwste eerst) en herinneringen voor de eigen rol.
 * 200 → { updates: FeedItem[], reminders: FeedReminder[], next_cursor: string | null } · 400 · 401
 * Herinneringen zitten alleen in de eerste pagina (zonder cursor).
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase } = auth.ctx;

  const parsed = parseSearchParams(request.nextUrl.searchParams, feedQuerySchema);
  if (!parsed.ok) return parsed.response;
  const { limit, cursor } = parsed.data;

  const [profile, updates, reminders] = await Promise.all([
    getOwnProfile(auth.ctx),
    supabase.rpc("get_feed_updates", { p_limit: limit, p_before_at: cursor?.at ?? null, p_before_id: cursor?.id ?? null }),
    cursor ? { data: [], error: null } : supabase.rpc("get_feed_reminders"),
  ]);
  const error = updates.error ?? reminders.error;
  if (error || !profile) return serverError("feed", error ?? "profiel ontbreekt");

  const rows = updates.data ?? [];
  const last = rows.length === limit ? rows[rows.length - 1] : null;
  return NextResponse.json(
    {
      updates: rows.map(toFeedItem),
      reminders: (reminders.data ?? []).map((r) => toFeedReminder(r, profile.role)),
      next_cursor: last ? `${last.at}~${last.id}` : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

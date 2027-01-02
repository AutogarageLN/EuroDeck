import { NextResponse } from "next/server";
import { serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";
import { feedSeenSchema } from "@/lib/validation/feed";
import { parseJsonBody } from "@/lib/validation/http";

/**
 * POST /api/feed/seen — alles tot en met dit tijdstip geldt als gezien.
 * Body: { seen_at } = `at` van het nieuwste getoonde bericht · 200 → { ok: true } · 400 · 401
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const parsed = await parseJsonBody(request, feedSeenSchema);
  if (!parsed.ok) return parsed.response;
  const { error } = await auth.ctx.supabase.rpc("mark_feed_seen", { p_seen_at: parsed.data.seen_at });
  if (error) return serverError("feed: seen", error);
  return NextResponse.json({ ok: true });
}

import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { emailTokenQuerySchema, RESET_PASSWORD_PATH } from "@/lib/validation/auth";
import { safeNextPath } from "@/lib/validation/common";

/**
 * GET /api/auth/callback
 * - `?code=...&next=/map`: PKCE-code (inloglink, e-mailbevestiging, wachtwoordherstel).
 *   Werkt alleen in de browser waarin de link is aangevraagd.
 * - `?token_hash=...&type=recovery`: herstellink uit een eigen mailsjabloon. Werkt op elk apparaat.
 *
 * Een herstellink komt altijd uit op /reset-password. Stuurt alleen door naar interne paden.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const token = emailTokenQuerySchema.safeParse({
    token_hash: searchParams.get("token_hash"),
    type: searchParams.get("type"),
  });

  const isRecovery = token.success && token.data.type === "recovery";
  const next = isRecovery ? RESET_PASSWORD_PATH : safeNextPath(searchParams.get("next"));
  const failed = () =>
    NextResponse.redirect(
      new URL(`/login?error=${next === RESET_PASSWORD_PATH ? "reset_link" : "auth_callback"}`, origin),
    );

  if ((!code && !token.success) || !isSupabaseConfigured()) return failed();

  const supabase = await createSupabaseServerClient();
  const { error } = token.success
    ? await supabase.auth.verifyOtp(token.data)
    : await supabase.auth.exchangeCodeForSession(code!);
  if (error) return failed();

  return NextResponse.redirect(new URL(next, origin));
}

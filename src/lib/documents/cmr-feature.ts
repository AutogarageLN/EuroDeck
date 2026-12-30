import type { NextResponse } from "next/server";
import { apiError } from "@/lib/api/respond";
import type { AuthContext } from "@/lib/supabase/auth";

/**
 * De digitale CMR komt in een latere update. De schakelaar staat in de database
 * (`digital_cmr_enabled()`), zodat de statusovergangen, API en UI altijd gelijk lopen.
 * Uit, of niet op te vragen = 409; aan = null.
 */
export async function digitalCmrUnavailable(ctx: AuthContext): Promise<NextResponse | null> {
  const { data, error } = await ctx.supabase.rpc("digital_cmr_enabled");
  if (!error && data === true) return null;
  return apiError(409, "cmr_coming_soon", "De digitale CMR komt in een latere update. Gebruik voor deze rit een papieren CMR.");
}

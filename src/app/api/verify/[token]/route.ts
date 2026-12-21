import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { verificationTokenParamsSchema } from "@/lib/validation/aviso";

/**
 * GET /api/verify/[token]  — PUBLIEK (geen sessie nodig)
 * Voor de poort van een compound die de QR-code op de afhaalmachtiging scant
 * (de pagina /verify/[token] roept deze route aan).
 * 200 → AuthorizationVerification: { status: valid|expired|revoked|cancelled|already_collected|invalid|not_found, ... }
 * Geeft alleen gegevens die al op de machtiging staan; nooit e-mail, telefoon, KvK of handtekeningen.
 * 400 ongeldig tokenformaat · 503 Supabase niet geconfigureerd
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!isSupabaseConfigured()) return apiError(503, "supabase_not_configured", "Supabase is niet geconfigureerd.");
  const parsed = verificationTokenParamsSchema.safeParse(await params);
  if (!parsed.success) return apiError(400, "invalid_token", "Ongeldige verificatiecode.");

  try {
    // Anon/sessie-client: verify_authorization is SECURITY DEFINER en beperkt zelf de velden.
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("verify_authorization", { p_token: parsed.data.token });
    if (error) return serverError("verify: rpc", error);
    const row = data?.[0] ?? { status: "not_found" };
    return NextResponse.json(row, {
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  } catch (err) {
    return serverError("verify", err);
  }
}

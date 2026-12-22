import type { User } from "@supabase/supabase-js";
import { apiError } from "@/lib/api/respond";
import { requireUser, type AuthResult } from "./auth";

/**
 * Staat het bevestigde e-mailadres van deze gebruiker in ADMIN_EMAILS (komma-gescheiden)?
 * Lege of ontbrekende env = niemand is admin. Gebruikt het adres uit Supabase Auth, nooit
 * `profiles.email` of user_metadata: die kan de gebruiker zelf wijzigen.
 */
export function isAdminUser(user: Pick<User, "email" | "email_confirmed_at">): boolean {
  const email = user.email?.trim().toLowerCase();
  if (!email || !user.email_confirmed_at) return false;
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .includes(email);
}

/** Zoals `requireUser()`, maar 403 `admin_only` voor niet-admins. Verplicht vóór elk service-role gebruik in /api/admin. */
export async function requireAdmin(): Promise<AuthResult> {
  const auth = await requireUser();
  if (!auth.ok) return auth;
  if (!isAdminUser(auth.ctx.user)) {
    return { ok: false, response: apiError(403, "admin_only", "Alleen beheerders hebben toegang.") };
  }
  return auth;
}

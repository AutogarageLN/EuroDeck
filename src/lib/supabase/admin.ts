import { createClient } from "@supabase/supabase-js";
import type { TypedSupabaseClient } from "./client";
import type { Database } from "@/types/database";
import { requireSupabaseEnv } from "./env";

/**
 * Service-role client: OMZEILT RLS.
 *
 * Alleen gebruiken in Route Handlers, en pas NADAT `requireUser()` de gebruiker
 * heeft geauthenticeerd en je zelf hebt gecontroleerd dat die gebruiker deze actie
 * mag uitvoeren (bijv. deelnemer van de rit). Zie CLAUDE.md regel 2.
 * Nooit importeren in een Client Component.
 */
export function createSupabaseAdminClient(): TypedSupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("createSupabaseAdminClient() mag alleen server-side worden gebruikt");
  }
  const { url } = requireSupabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY ontbreekt (alleen server-side env var)");
  }
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

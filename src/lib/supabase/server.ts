import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { TypedSupabaseClient } from "./client";
import type { Database } from "@/types/database";
import { requireSupabaseEnv } from "./env";

/**
 * Supabase-client voor Server Components, Route Handlers en Server Actions.
 * Werkt met de sessie van de ingelogde gebruiker (RLS blijft actief).
 */
export async function createSupabaseServerClient(): Promise<TypedSupabaseClient> {
  const { url, anonKey } = requireSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Aangeroepen vanuit een Server Component: cookies zijn daar read-only.
          // De middleware ververst de sessie, dus dit mag genegeerd worden.
        }
      },
    },
  });
}

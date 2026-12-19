import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { TypedSupabaseClient } from "./client";
import type { ProfileRow } from "@/types/database";
import { isSupabaseConfigured } from "./env";
import { createSupabaseServerClient } from "./server";

export type AuthContext = {
  supabase: TypedSupabaseClient;
  user: User;
};

export type AuthResult =
  | { ok: true; ctx: AuthContext }
  | { ok: false; response: NextResponse };

/**
 * Voor Route Handlers: geeft de ingelogde gebruiker of een kant-en-klare 401/503.
 *
 * ```ts
 * const auth = await requireUser();
 * if (!auth.ok) return auth.response;
 * const { supabase, user } = auth.ctx;
 * ```
 */
export async function requireUser(): Promise<AuthResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: NextResponse.json({ error: "supabase_not_configured" }, { status: 503 }),
    };
  }
  const supabase = await createSupabaseServerClient();
  // getUser() valideert het token bij Supabase Auth (getSession() doet dat niet).
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  return { ok: true, ctx: { supabase, user: data.user } };
}

/** Profiel van de ingelogde gebruiker (RLS: eigen profiel is altijd leesbaar). */
export async function getOwnProfile(ctx: AuthContext): Promise<ProfileRow | null> {
  const { data } = await ctx.supabase.from("profiles").select("*").eq("id", ctx.user.id).maybeSingle();
  return data;
}

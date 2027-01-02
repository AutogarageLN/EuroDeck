import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { requiredRoleForPage, ROLE_HOME } from "@/lib/roles";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

/** Pagina's die een sessie vereisen. Alles daarbuiten (/, /login, /brand/*, ...) is publiek. */
export const PROTECTED_PAGE_PREFIXES = ["/feed", "/map", "/driver", "/shipments", "/documents", "/profile", "/admin", "/reset-password", "/aanmelden/bewijs"] as const;

/** Route waar Supabase Auth (magic link / PKCE) de `?code=` inwisselt voor een sessie. */
export const AUTH_CALLBACK_PATH = "/api/auth/callback";

export function isProtectedPage(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Ververst de Supabase-sessiecookie bij elk request en beschermt de app-pagina's.
 *
 * - Zonder Supabase-config: doet niets (UI draait in demo-modus).
 * - `?code=` op een willekeurige pagina (magic link): doorsturen naar de callback.
 * - Beschermde pagina zonder sessie: redirect naar `/login?next=<pad>`.
 * - Pagina van de andere rol (zie `@/lib/roles`): redirect naar de eigen startpagina.
 *   Dit is alleen navigatie; de echte afscherming zit in RLS en de RPC's.
 * - API-routes worden niet geredirect; die geven zelf 401 via `requireUser()`.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return NextResponse.next({ request });

  const { pathname, searchParams } = request.nextUrl;

  const code = searchParams.get("code");
  if (code && !pathname.startsWith("/api/")) {
    const callback = request.nextUrl.clone();
    callback.pathname = AUTH_CALLBACK_PATH;
    callback.search = "";
    callback.searchParams.set("code", code);
    callback.searchParams.set("next", pathname);
    return NextResponse.redirect(callback);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Niet verwijderen: getUser() ververst het token en schrijft de cookie via setAll.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Cookies die Supabase net heeft gezet (bijv. ververste of opgeruimde sessie) meenemen.
  const redirectTo = (path: string, next?: string) => {
    const target = request.nextUrl.clone();
    target.pathname = path;
    target.search = "";
    if (next) target.searchParams.set("next", next);
    const redirect = NextResponse.redirect(target);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  };

  if (!user && isProtectedPage(pathname)) return redirectTo("/login", pathname);

  const requiredRole = requiredRoleForPage(pathname);
  if (user && requiredRole) {
    // Uit profiles, niet uit user_metadata: die kan de gebruiker zelf wijzigen.
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile && profile.role !== requiredRole) return redirectTo(ROLE_HOME[profile.role]);
  }

  return response;
}

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

/** Pagina's die een sessie vereisen. Alles daarbuiten (/, /login, /brand/*, ...) is publiek. */
export const PROTECTED_PAGE_PREFIXES = ["/map", "/driver", "/shipments", "/documents", "/profile", "/admin", "/reset-password"] as const;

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

  if (!user && isProtectedPage(pathname)) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    login.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(login);
    // Cookies die Supabase net heeft gezet (bijv. opgeruimde sessie) meenemen.
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }

  return response;
}

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { canOpenPage, requiredRoleForPage, SIGNUP_PATHS } from "@/lib/roles";
import { isProtectedPage, updateSession } from "@/lib/supabase/middleware";
import { signupMetadata, signupSchema } from "@/lib/validation";

const state = vi.hoisted(() => ({ role: null as string | null, user: { id: "u1" } as { id: string } | null }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.role ? { role: state.role } : null }) }) }),
    }),
  }),
}));

const visit = async (path: string) =>
  (await updateSession(new NextRequest(`http://localhost:3040${path}`))).headers.get("location");

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  state.user = { id: "u1" };
  state.role = null;
});

describe("pagina's per rol", () => {
  it("kent alleen de pagina's van één rol", () => {
    expect(requiredRoleForPage("/driver")).toBe("transporter");
    expect(requiredRoleForPage("/shipments/new")).toBe("dealer");
    for (const p of ["/map", "/shipments", "/shipments/newer", "/documents", "/drivers"]) expect(requiredRoleForPage(p), p).toBeNull();
    expect(canOpenPage("dealer", "/driver")).toBe(false);
    expect(canOpenPage("dealer", "/map")).toBe(true);
  });

  it("aanmeldroutes zijn zonder sessie bereikbaar", () => {
    for (const p of Object.values(SIGNUP_PATHS)) expect(isProtectedPage(p), p).toBe(false);
  });

  it("stuurt een gebruiker van de pagina van de andere rol weg", async () => {
    state.role = "dealer";
    expect(await visit("/driver")).toBe("http://localhost:3040/map");
    expect(await visit("/shipments/new?from=x")).toBeNull();
    state.role = "transporter";
    expect(await visit("/shipments/new?from=x")).toBe("http://localhost:3040/driver");
    expect(await visit("/driver")).toBeNull();
  });

  it("zonder profiel geen redirect-lus, zonder sessie naar login", async () => {
    expect(await visit("/driver")).toBeNull();
    state.user = null;
    expect(await visit("/driver")).toBe("http://localhost:3040/login?next=%2Fdriver");
  });
});

describe("aanmelden per rol", () => {
  const base = {
    email: " a@b.nl ", password: "lang-genoeg-1", company_name: "Bedrijf", contact_name: "Sam",
    kvk_number: "12345678", vat_number: "NL001234567B01", country_code: "nl", city: "",
  };

  it.each(["dealer", "transporter"])("%s: KvK en btw zijn verplicht, wachtwoord gaat niet mee in de metadata", (role) => {
    expect(signupMetadata(signupSchema.parse({ ...base, role }))).toEqual({
      role, company_name: "Bedrijf", contact_name: "Sam", kvk_number: "12345678", vat_number: "NL001234567B01", country_code: "NL", city: null,
    });
    for (const f of ["kvk_number", "vat_number", "company_name"]) {
      const r = signupSchema.safeParse({ ...base, role, [f]: " " });
      expect(r.success ? null : r.error.issues[0]?.path).toEqual([f]);
    }
  });
});

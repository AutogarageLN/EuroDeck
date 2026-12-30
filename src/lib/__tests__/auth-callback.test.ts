import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { exchangeCodeForSession, verifyOtp } = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/lib/supabase/env", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { exchangeCodeForSession, verifyOtp } }),
}));

import { GET } from "@/app/api/auth/callback/route";
import { changePasswordSchema, passwordErrorMessage } from "@/lib/validation";

const go = async (query: string) =>
  (await GET(new NextRequest(`https://app.test/api/auth/callback?${query}`))).headers.get("location");

describe("auth callback", () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    verifyOtp.mockReset().mockResolvedValue({ error: null });
  });

  it("wisselt een code in en gaat naar next", async () => {
    expect(await go("code=abc&next=/reset-password")).toBe("https://app.test/reset-password");
    expect(exchangeCodeForSession).toHaveBeenCalledWith("abc");
    expect(await go("code=abc&next=//evil.com")).toBe("https://app.test/map");
  });

  it("herstellink met token_hash komt altijd op /reset-password uit", async () => {
    expect(await go("token_hash=h&type=recovery&next=/map")).toBe("https://app.test/reset-password");
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "h", type: "recovery" });
  });

  it("weigert onbekende types en ontbrekende tokens zonder Supabase aan te roepen", async () => {
    expect(await go("token_hash=h&type=email_change")).toBe("https://app.test/login?error=auth_callback");
    expect(await go("type=recovery&next=/reset-password")).toBe("https://app.test/login?error=reset_link");
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("verlopen link geeft de juiste melding", async () => {
    verifyOtp.mockResolvedValue({ error: new Error("expired") });
    exchangeCodeForSession.mockResolvedValue({ error: new Error("expired") });
    expect(await go("token_hash=h&type=recovery")).toBe("https://app.test/login?error=reset_link");
    expect(await go("code=x&next=/reset-password")).toBe("https://app.test/login?error=reset_link");
    expect(await go("code=x&next=/map")).toBe("https://app.test/login?error=auth_callback");
  });
});

describe("nieuw wachtwoord", () => {
  it("eist lengte en gelijke invoer", () => {
    const ok = (password: string, confirm = password) => changePasswordSchema.safeParse({ password, confirm }).success;
    expect(ok("tien-teken")).toBe(true);
    expect(ok("kort")).toBe(false);
    expect(ok("tien-teken", "anders-dan-dit")).toBe(false);
    expect(ok("é".repeat(37))).toBe(false);
  });

  it("vertaalt fouten zonder technische tekst", () => {
    expect(passwordErrorMessage("same_password")).toContain("ander wachtwoord");
    expect(passwordErrorMessage(undefined)).toContain("mislukt");
  });
});

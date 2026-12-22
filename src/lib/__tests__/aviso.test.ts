import { describe, expect, it, vi } from "vitest";
import { buildAvisoEmail, type AvisoEmailInput } from "@/lib/aviso";
import { sendEmail } from "@/lib/email";
import { authorizationVerifyUrl, getAppUrl } from "@/lib/app-url";
import { generateVerificationToken, isVerificationToken } from "@/lib/pdf/qr";
import { avisoRequestSchema, verificationTokenParamsSchema } from "@/lib/validation/aviso";

const base: AvisoEmailInput = {
  language: "nl",
  referenceCode: "ED-1234ABCD",
  plannedPickupAt: "2026-12-23T08:30:00Z",
  timeZone: "Europe/Berlin",
  locationName: "ATC Pick-up Weeze",
  vehicle: { make: "Volkswagen", model: "Golf", licensePlate: "XX123Y", vin: "WVWZZZ1KZAW000001" },
  pickupReference: "REL-778",
  carrierCompany: "Kowalski Transport",
  principalCompany: "Autogarage <LN>",
  truckPlate: "WX1234A",
  driverFullName: "Piotr Kowalski",
  authorization: { docNumber: "AUTH-20261221-X", verifyUrl: "https://eurodeck.example/verify/abc" },
  note: null,
};

describe("buildAvisoEmail", () => {
  it("bevat voertuig, code, chauffeur, lokale tijd en verificatielink", () => {
    const m = buildAvisoEmail(base);
    expect(m.subject).toContain("Aviso ophalen");
    expect(m.subject).toContain("XX123Y");
    expect(m.text).toContain("REL-778");
    expect(m.text).toContain("Piotr Kowalski");
    expect(m.text).toContain("09:30"); // 08:30 UTC = 09:30 Berlijn (winter)
    expect(m.text).toContain("https://eurodeck.example/verify/abc");
    expect(m.html).toContain('href="https://eurodeck.example/verify/abc"');
  });

  it("escapet HTML en houdt het onderwerp op één regel", () => {
    const m = buildAvisoEmail({ ...base, locationName: "Compound\r\nBcc: x@y.z", note: "<script>alert(1)</script>" });
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.html).toContain("Autogarage &lt;LN&gt;");
    expect(m.html).not.toContain("<script>");
  });

  it("vertaalt naar DE/EN en laat lege velden weg", () => {
    const de = buildAvisoEmail({ ...base, language: "de", pickupReference: null, authorization: null });
    expect(de.subject).toContain("Avis Abholung");
    expect(de.text).not.toContain("Abholcode");
    expect(de.html).not.toContain("href=");
    expect(buildAvisoEmail({ ...base, language: "en" }).text).toContain("Planned pickup");
  });

  it("linkt nooit naar een niet-http(s) URL", () => {
    const m = buildAvisoEmail({ ...base, authorization: { docNumber: "A", verifyUrl: "javascript:alert(1)" } });
    expect(m.html).not.toContain("javascript:");
  });
});

describe("sendEmail zonder bijlage", () => {
  it("stuurt geen attachments-veld mee", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.RESEND_FROM_EMAIL = "noreply@eurodeck.example";
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 })) as unknown as typeof fetch;
    const r = await sendEmail({ to: ["planning@compound.example"], subject: "s", html: "h", text: "t" }, f);
    expect(r).toEqual({ ok: true, id: "em_1" });
    const body = JSON.parse(String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body));
    expect(body.attachments).toBeUndefined();
  });
});

describe("verificatie", () => {
  it("token is 64 hex en uniek", () => {
    const a = generateVerificationToken();
    expect(isVerificationToken(a)).toBe(true);
    expect(a).not.toBe(generateVerificationToken());
    expect(verificationTokenParamsSchema.safeParse({ token: a }).success).toBe(true);
    expect(verificationTokenParamsSchema.safeParse({ token: "../../etc" }).success).toBe(false);
  });

  it("bouwt de verify-URL uit NEXT_PUBLIC_APP_URL zonder dubbele slash", () => {
    const old = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "https://app.eurodeck.example/";
    expect(authorizationVerifyUrl("abc")).toBe("https://app.eurodeck.example/verify/abc");
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(getAppUrl("https://preview.vercel.app")).toBe("https://preview.vercel.app");
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    expect(getAppUrl("http://localhost:3040")).toBe("http://localhost:3040");
    expect(getAppUrl()).toBe("http://localhost:3000");
    process.env.NEXT_PUBLIC_APP_URL = "https://app.eurodeck.example";
    expect(getAppUrl("http://localhost:3040")).toBe("https://app.eurodeck.example");
    if (old === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = old;
  });
});

describe("avisoRequestSchema", () => {
  it("accepteert minimale body en weigert onbekende velden", () => {
    expect(avisoRequestSchema.parse({ planned_pickup_at: "2026-12-23T08:30:00+01:00" })).toMatchObject({ language: "nl", force: false });
    expect(avisoRequestSchema.safeParse({ planned_pickup_at: "2026-12-23T08:30:00Z", bsn: "123456789" }).success).toBe(false);
    expect(avisoRequestSchema.safeParse({ planned_pickup_at: "morgen" }).success).toBe(false);
    expect(avisoRequestSchema.safeParse({ planned_pickup_at: "2026-12-23T08:30:00Z", recipients: [] }).success).toBe(false);
  });
});

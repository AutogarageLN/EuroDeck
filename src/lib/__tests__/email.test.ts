import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDocumentEmail, escapeHtml, sendEmail } from "@/lib/email";
import { CMR_DISCLAIMER_NL } from "@/lib/validation/document";

describe("buildDocumentEmail", () => {
  it("bevat disclaimer, escapet HTML en houdt het onderwerp op één regel", () => {
    const m = buildDocumentEmail({
      docType: "cmr",
      docNumber: "CMR-20261221-AAAA",
      language: "nl",
      referenceCode: "ED-1\r\nBcc: x@y.z",
      senderCompany: "<script>alert(1)</script>",
    });
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain(escapeHtml(CMR_DISCLAIMER_NL));
    expect(m.text).toContain(CMR_DISCLAIMER_NL);
  });
});

describe("sendEmail", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("geeft 503 zonder configuratie en roept fetch niet aan", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const f = vi.fn();
    const r = await sendEmail({ to: ["a@b.nl"], subject: "s", html: "h", text: "t", attachment: { filename: "x.pdf", content: new Uint8Array([1]) } }, f);
    expect(r).toEqual({ ok: false, status: 503, message: expect.any(String) });
    expect(f).not.toHaveBeenCalled();
  });

  it("stuurt de PDF base64 als bijlage naar Resend", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@eurodeck.com");
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "email_123" }), { status: 200 }));
    const r = await sendEmail(
      { to: ["a@b.nl"], subject: "s", html: "h", text: "t", attachment: { filename: "x.pdf", content: new Uint8Array([37, 80, 68, 70]) }, replyTo: "me@x.nl" },
      f as unknown as typeof fetch,
    );
    expect(r).toEqual({ ok: true, id: "email_123" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const body = JSON.parse(init.body as string);
    expect(body.from).toBe("EuroDeck <noreply@eurodeck.com>");
    expect(body.reply_to).toBe("me@x.nl");
    expect(body.attachments[0]).toEqual({ filename: "x.pdf", content: "JVBERg==" });
  });
});

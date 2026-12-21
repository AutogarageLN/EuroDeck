/**
 * Resend-integratie via de REST API (geen SDK nodig). Server-side only.
 * Env: RESEND_API_KEY, RESEND_FROM_EMAIL (geverifieerd domein in Resend), optioneel NEXT_PUBLIC_APP_URL.
 */
import type { DocLang, DocType } from "@/types/database";
import { AUTH_DISCLAIMERS, DISCLAIMERS } from "@/lib/pdf/i18n";

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim());
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Geen CR/LF in onderwerpregels (header-injectie). */
export function oneLine(s: string): string {
  return s.replace(/[\r\n]+/g, " ").trim();
}

const COPY: Record<DocLang, { cmr: string; authorization: string; intro: string; sentBy: string; reference: string }> = {
  nl: { cmr: "CMR-vrachtbrief", authorization: "Afhaalmachtiging", intro: "In de bijlage vindt u het volgende document:", sentBy: "Verstuurd door", reference: "Ritreferentie" },
  de: { cmr: "CMR-Frachtbrief", authorization: "Abholvollmacht", intro: "Im Anhang finden Sie folgendes Dokument:", sentBy: "Gesendet von", reference: "Fahrtreferenz" },
  en: { cmr: "CMR consignment note", authorization: "Pickup authorization", intro: "Please find the following document attached:", sentBy: "Sent by", reference: "Shipment reference" },
};

export type DocumentEmailInput = {
  docType: DocType;
  docNumber: string;
  language: DocLang;
  referenceCode: string;
  senderCompany: string;
};

export function buildDocumentEmail(input: DocumentEmailInput): { subject: string; html: string; text: string } {
  const c = COPY[input.language];
  const title = input.docType === "cmr" ? c.cmr : c.authorization;
  const disclaimer = input.docType === "cmr" ? DISCLAIMERS[input.language] : AUTH_DISCLAIMERS[input.language];
  const subject = oneLine(`EuroDeck · ${title} ${input.docNumber} · ${input.referenceCode}`);
  const text = [
    c.intro,
    `${title}: ${input.docNumber}`,
    `${c.reference}: ${input.referenceCode}`,
    `${c.sentBy}: ${input.senderCompany}`,
    "",
    "MVP-disclaimer: " + disclaimer,
  ].join("\n");
  const e = escapeHtml;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#F8FAFC;font-family:Inter,Arial,sans-serif;color:#0B1220">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:24px">
<div style="font-weight:700;color:#F97316;font-size:14px;margin-bottom:16px">EuroDeck</div>
<p style="margin:0 0 12px">${e(c.intro)}</p>
<table style="font-size:14px;border-collapse:collapse;margin-bottom:16px">
<tr><td style="color:#64748B;padding:2px 12px 2px 0">${e(title)}</td><td style="font-weight:600">${e(input.docNumber)}</td></tr>
<tr><td style="color:#64748B;padding:2px 12px 2px 0">${e(c.reference)}</td><td>${e(input.referenceCode)}</td></tr>
<tr><td style="color:#64748B;padding:2px 12px 2px 0">${e(c.sentBy)}</td><td>${e(input.senderCompany)}</td></tr>
</table>
<p style="margin:0;padding:12px;border-radius:10px;background:#FFF7ED;color:#9A3412;font-size:12px;line-height:1.5"><strong>MVP-disclaimer:</strong> ${e(disclaimer)}</p>
</div></body></html>`;
  return { subject, html, text };
}

export type SendEmailInput = {
  to: string[];
  subject: string;
  html: string;
  text: string;
  /** Optioneel: aviso-mails hebben geen bijlage. */
  attachment?: { filename: string; content: Uint8Array };
  replyTo?: string | null;
  idempotencyKey?: string;
};

export type SendEmailResult = { ok: true; id: string } | { ok: false; status: number; message: string };

export async function sendEmail(input: SendEmailInput, fetchImpl: typeof fetch = fetch): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) return { ok: false, status: 503, message: "Resend is niet geconfigureerd" };

  const body = {
    from: from.includes("<") ? from : `EuroDeck <${from}>`,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    ...(input.replyTo ? { reply_to: input.replyTo } : {}),
    ...(input.attachment
      ? { attachments: [{ filename: input.attachment.filename, content: Buffer.from(input.attachment.content).toString("base64") }] }
      : {}),
  };

  try {
    const res = await fetchImpl(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!res.ok || !json?.id) return { ok: false, status: res.status, message: json?.message ?? `HTTP ${res.status}` };
    return { ok: true, id: json.id };
  } catch (err) {
    return { ok: false, status: 502, message: err instanceof Error ? err.message : "netwerkfout" };
  }
}

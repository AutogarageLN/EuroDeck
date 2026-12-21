"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Mail, Send, X } from "lucide-react";
import { CMR_DISCLAIMER_NL, shipmentEmailSchema } from "@/lib/validation";

interface EmailDocumentModalProps {
  open: boolean;
  shipmentId: string;
  documentId: string;
  docNumber: string;
  docTypeLabel: string;
  defaultRecipients?: string[];
  onClose: () => void;
  onSent?: (recipients: string[]) => void;
}

export function EmailDocumentModal({
  open,
  shipmentId,
  documentId,
  docNumber,
  docTypeLabel,
  defaultRecipients = [],
  onClose,
  onSent,
}: EmailDocumentModalProps) {
  const [recipientsText, setRecipientsText] = useState(
    defaultRecipients.join(", ")
  );
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const recipients = recipientsText
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const isDemoDoc =
      shipmentId.startsWith("demo-") || documentId.startsWith("demo-");

    if (!isDemoDoc) {
      const parsed = shipmentEmailSchema.safeParse({
        document_id: documentId,
        recipients,
      });
      if (!parsed.success) {
        setErrorMsg(
          parsed.error.issues[0]?.message ??
            "Vul minimaal één geldig e-mailadres in (max. 5)."
        );
        return;
      }
    } else if (recipients.length === 0) {
      setErrorMsg("Vul minimaal één e-mailadres in.");
      return;
    }

    setSending(true);
    try {
      if (isDemoDoc) {
        setSuccessMsg(
          `Demo: ${docTypeLabel} (${docNumber}) verzonden naar ${recipients.join(
            ", "
          )}.`
        );
        onSent?.(recipients);
        return;
      }

      const res = await fetch(`/api/shipments/${shipmentId}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: documentId,
          recipients,
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        error?: string;
        code?: string;
      } | null;

      if (!res.ok) {
        const fallback =
          res.status === 403
            ? "Geen toegang tot dit document of deze rit."
            : res.status === 503
            ? "E-mailservice (Resend) is nog niet geconfigureerd."
            : "Versturen via Resend mislukt.";
        throw new Error(body?.error ?? fallback);
      }

      setSuccessMsg(
        `Document ${docNumber} is verzonden naar ${recipients.join(", ")}.`
      );
      onSent?.(recipients);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Kon e-mail niet versturen."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-label={`Verstuur ${docNumber} per e-mail`}
    >
      <div className="w-full max-w-md rounded-[14px] border border-[#263554] bg-[#111B2E] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#263554] pb-3">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-[#F97316]" />
            <div>
              <h2 className="text-base font-bold text-[#F8FAFC]">
                Document mailen
              </h2>
              <p className="text-xs text-[#94A3B8] tabular-nums">
                {docTypeLabel} · {docNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluit venster"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#263554] bg-[#1A2742] text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSend} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
              Ontvangers (komma-gescheiden, max. 5 adressen)
            </label>
            <input
              type="text"
              required
              value={recipientsText}
              onChange={(e) => setRecipientsText(e.target.value)}
              placeholder="afzender@autohaus.de, planning@dealer.nl"
              className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
            />
          </div>

          <p className="rounded-[10px] border border-[#263554] bg-[#0B1220] p-3 text-[11px] leading-relaxed text-[#94A3B8]">
            {CMR_DISCLAIMER_NL}
          </p>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[#10B981]/40 bg-[#10B981]/10 p-3 text-xs text-[#A7F3D0]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-[10px] border border-[#263554] bg-[#1A2742] px-4 text-sm font-medium text-[#F8FAFC]"
            >
              Sluiten
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white hover:bg-[#EA580C] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {sending ? "Versturen..." : "Verstuur PDF"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

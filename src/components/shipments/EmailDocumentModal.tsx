"use client";

import { useState } from "react";
import { X } from "lucide-react";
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
          `${docTypeLabel} (${docNumber}) verzonden naar ${recipients.join(
            ", "
          )} (demo-modus).`
        );
        onSent?.(recipients);
        return;
      }

      const res = await fetch(`/api/shipments/${shipmentId}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_id: documentId, recipients }),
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
            : "Versturen mislukt.";
        throw new Error(body?.error ?? fallback);
      }

      setSuccessMsg(`Verzonden naar ${recipients.join(", ")}.`);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-label={`Verstuur ${docNumber} per e-mail`}
    >
      <div className="w-full max-w-md rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Document mailen
            </h2>
            <p className="text-[12px] tabular-nums text-[var(--text-secondary)]">
              {docTypeLabel} · {docNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSend} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
              Ontvangers (komma-gescheiden, max. 5)
            </label>
            <input
              type="text"
              required
              value={recipientsText}
              onChange={(e) => setRecipientsText(e.target.value)}
              placeholder="afzender@autohaus.de, planning@bedrijf.nl"
              className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <p className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {CMR_DISCLAIMER_NL}
          </p>

          {errorMsg && (
            <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-[12px] text-[var(--status-danger)]">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-[8px] border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 px-3 py-2 text-[12px] text-[var(--status-available)]">
              {successMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[13px] font-medium text-[var(--text-primary)]"
            >
              Sluiten
            </button>
            <button
              type="submit"
              disabled={sending}
              className="h-10 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {sending ? "Versturen..." : "Verstuur PDF"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

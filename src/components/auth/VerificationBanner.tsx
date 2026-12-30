"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, FileUp } from "lucide-react";
import { isSupabaseConfigured } from "@/components/lib/supabase-browser";
import type { UserRole } from "@/components/lib/types";
import type { CompanyVerification } from "@/types/database";

interface VerificationBannerProps {
  role: UserRole | null;
  /** Optionele compacte weergave (bijv. in het smalle 350px paneel op /map). */
  compact?: boolean;
  /** Optionele context-specifieke subtekst wanneer status `pending` is. */
  pendingDetail?: string;
}

export function VerificationBanner({
  role,
  compact = false,
  pendingDetail,
}: VerificationBannerProps) {
  const [verification, setVerification] = useState<CompanyVerification | null>(
    null
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/company/verification", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as CompanyVerification;
        if (!cancelled) setVerification(data);
      } catch {
        // Fallback naar neutrale melding "Uw account wordt gecontroleerd"
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const status = verification?.status ?? "pending";
  const needsUpload = status === "required" || status === "rejected";
  const defaultPendingDetail =
    role === "transporter"
      ? "Daarna ziet u autobedrijven met open ritten en kunt u zich op de kaart zetten."
      : role === "dealer"
      ? "Daarna kunt u transporteurs bekijken en ritten plaatsen."
      : "Na goedkeuring krijgt u volledige toegang tot EuroDeck.";

  if (needsUpload) {
    const isRejected = status === "rejected";
    return (
      <div
        className={`rounded-[10px] border p-4 space-y-2.5 ${
          isRejected
            ? "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10"
            : "border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10"
        }`}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isRejected
                ? "text-[var(--status-danger)]"
                : "text-[var(--status-warning)]"
            }`}
          />
          <div className="min-w-0 space-y-1">
            <p
              className={`text-[13px] font-semibold ${
                isRejected
                  ? "text-[var(--status-danger)]"
                  : "text-[var(--status-warning)]"
              }`}
            >
              {isRejected
                ? "Uw bedrijfsbewijs is afgewezen"
                : "Bedrijfsbewijs vereist voor goedkeuring"}
            </p>
            <p className="text-[12px] leading-relaxed text-[var(--text-primary)]">
              {isRejected && verification?.rejection_reason
                ? `Reden: ${verification.rejection_reason}`
                : "Upload een KvK-uittreksel of buitenlands equivalent zodat EuroDeck uw account kan goedkeuren."}
            </p>
          </div>
        </div>

        <Link
          href="/aanmelden/bewijs"
          className={`inline-flex items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] ${
            compact ? "min-h-[40px] w-full" : "min-h-[40px]"
          }`}
        >
          <FileUp className="h-3.5 w-3.5" />
          {isRejected ? "Nieuw bewijs uploaden" : "Bedrijfsbewijs uploaden"}
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-[10px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-4 space-y-2">
      <div className="flex items-start gap-2.5">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
        <div className="min-w-0 space-y-1">
          <p className="text-[13px] font-semibold text-[var(--status-warning)]">
            Uw account wordt gecontroleerd
          </p>
          <p className="text-[12px] leading-relaxed text-[var(--text-primary)]">
            {pendingDetail ?? defaultPendingDetail}
          </p>
        </div>
      </div>
      <div className="pl-6">
        <Link
          href="/aanmelden/bewijs"
          className="text-[12px] font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--accent-primary)]"
        >
          Status bekijken
        </Link>
      </div>
    </div>
  );
}

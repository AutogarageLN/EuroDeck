"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Building2, MapPin, RefreshCw, X } from "lucide-react";
import type { OpenDealer, OpenShipment } from "@/components/lib/types";
import { ROLE_LABELS } from "@/lib/roles";

interface DealerSlideOverProps {
  dealer: OpenDealer | null;
  openShipments: OpenShipment[];
  loadingShipments?: boolean;
  onRefresh?: () => void;
  onClose: () => void;
}

function formatKg(val: number): string {
  return String(Math.round(val)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function DealerSlideOver({
  dealer,
  openShipments,
  loadingShipments = false,
  onRefresh,
  onClose,
}: DealerSlideOverProps) {
  useEffect(() => {
    if (!dealer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dealer, onClose]);

  const dealerShipments = useMemo(() => {
    if (!dealer) return [];
    const byId = new Map(openShipments.map((s) => [s.id, s]));
    return dealer.shipment_ids
      .map((id) => byId.get(id))
      .filter((s): s is OpenShipment => s !== undefined);
  }, [dealer, openShipments]);

  if (!dealer) return null;

  const displayName = dealer.company_name ?? ROLE_LABELS.dealer;

  return (
    <div
      className="fixed inset-x-0 bottom-14 z-50 md:inset-y-0 md:left-auto md:right-0 md:bottom-0 md:top-0 md:w-[400px]"
      role="dialog"
      aria-label={`Open ritten van ${displayName}`}
    >
      <div className="flex max-h-[80vh] md:max-h-full md:h-full flex-col border-t md:border-t-0 md:border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-t-[12px] md:rounded-none">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-primary)]">
                <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                {ROLE_LABELS.dealer}
              </span>
              <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                {dealer.open_count}{" "}
                {dealer.open_count === 1 ? "open rit" : "open ritten"}
              </span>
            </div>

            <h2 className="mt-1.5 truncate text-[16px] font-semibold text-[var(--text-primary)]">
              {displayName}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-[var(--text-secondary)]">
              <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">
                {dealer.pickup_city} ({dealer.pickup_country})
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Sluit detailpaneel"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
            Locatie bij benadering. Het exacte ophaaladres, kenteken en
            contactgegevens worden pas gedeeld na de match.
          </div>

          {loadingShipments && dealerShipments.length === 0 ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2"
                >
                  <div className="h-4 w-40 animate-pulse rounded bg-[var(--bg-elevated)]" />
                  <div className="h-3 w-52 animate-pulse rounded bg-[var(--bg-elevated)]" />
                </div>
              ))}
            </div>
          ) : dealerShipments.length === 0 ? (
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 text-center space-y-2.5">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Geen open ritten meer gevonden
              </p>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Deze rit is mogelijk zojuist geaccepteerd of geannuleerd.
              </p>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Vernieuwen
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {dealerShipments.map((s) => (
                <li
                  key={s.id}
                  className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                        {s.reference_code}
                      </div>
                      <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {s.make} {s.model}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                        {s.target_price_eur != null
                          ? `€${s.target_price_eur}`
                          : "Op bod"}
                      </div>
                      <div className="text-[10px] text-[var(--text-secondary)]">
                        {s.pricing_mode === "fixed" ? "Vaste prijs" : "Bieden"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-primary)]">
                    <span className="truncate">
                      {s.pickup_city} ({s.pickup_country})
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-secondary)]" />
                    <span className="truncate">
                      {s.dropoff_city} ({s.dropoff_country})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    {s.weight_kg != null && (
                      <span className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 tabular-nums">
                        {formatKg(s.weight_kg)} kg
                      </span>
                    )}
                    {s.length_mm != null && (
                      <span className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 tabular-nums">
                        {(s.length_mm / 1000).toFixed(2)} m
                      </span>
                    )}
                    {!s.is_running && (
                      <span className="rounded-[5px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-1.5 py-0.5 text-[var(--status-warning)]">
                        Niet rijdend
                      </span>
                    )}
                    {s.requires_winch && (
                      <span className="rounded-[5px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-1.5 py-0.5 text-[var(--status-warning)]">
                        Lier verplicht
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/shipments/${encodeURIComponent(s.id)}`}
                    className="flex min-h-[40px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    Rit bekijken
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

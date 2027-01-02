"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { formatLicensePlate } from "@/components/lib/format-plate";
import { formatTripDates } from "@/components/lib/format-trip-dates";
import {
  TRAILER_TYPE_LABELS,
  type LiveDriver,
  type TrailerType,
} from "@/components/lib/types";

interface DriverSlideOverProps {
  driver: LiveDriver | null;
  onClose: () => void;
  showOfferButton?: boolean;
}

const DEFAULT_TRAILER_CAPACITY: Record<TrailerType, number> = {
  single_deck: 1,
  enclosed: 2,
  double_deck: 3,
  open_multi: 8,
};

function formatExpiry(expiresAt: string, nowMs: number | null): {
  label: string;
  soon: boolean;
} {
  if (nowMs === null) return { label: "Actief", soon: false };
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) return { label: "Verlopen", soon: true };
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const rem = hours % 24;
    return { label: `Nog ${days}d ${rem}u`, soon: false };
  }
  return { label: `Nog ${hours}u ${mins}m`, soon: hours < 3 };
}

export function DriverSlideOver({
  driver,
  onClose,
  showOfferButton = false,
}: DriverSlideOverProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, [driver?.id]);

  useEffect(() => {
    if (!driver) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [driver, onClose]);

  if (!driver) return null;

  const totalCapacity = Math.max(
    DEFAULT_TRAILER_CAPACITY[driver.trailer_type] ?? 2,
    driver.free_spots
  );
  const occupiedSpots = Math.max(0, totalCapacity - driver.free_spots);
  const freePercent = Math.round((driver.free_spots / totalCapacity) * 100);
  const expiry = formatExpiry(driver.expires_at, nowMs);
  const tripDatesLabel = formatTripDates(
    driver.departure_date,
    driver.arrival_date
  );

  return (
    <div
      className="fixed inset-x-0 bottom-14 z-50 md:inset-y-0 md:left-auto md:right-0 md:bottom-0 md:top-0 md:w-[380px]"
      role="dialog"
      aria-label={`Details van ${driver.company_name}`}
    >
      <div className="flex max-h-[78vh] md:max-h-full md:h-full flex-col border-t md:border-t-0 md:border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-t-[12px] md:rounded-none">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--status-available)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-available)]" />
                Beschikbaar
              </span>
              {driver.is_demo && (
                <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                  Demo
                </span>
              )}
              <span
                className={`text-[11px] tabular-nums ${
                  expiry.soon
                    ? "text-[var(--status-warning)] font-medium"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                · {expiry.label}
              </span>
            </div>

            <h2 className="mt-1.5 truncate text-[16px] font-semibold text-[var(--text-primary)]">
              {driver.company_name}
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Chauffeur: {driver.driver_name}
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
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Route */}
          <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Route
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
              <span className="truncate">{driver.current_label}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
              <span className="truncate">
                {driver.destination_label || "Flexibele bestemming"}
              </span>
            </div>
            {tripDatesLabel && (
              <div className="mt-1.5 text-[12px] tabular-nums text-[var(--text-secondary)]">
                {tripDatesLabel}
              </div>
            )}
          </div>

          {/* Visual Capacity Bar (Vrij / Bezet) */}
          <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium text-[var(--text-primary)]">
                Laadcapaciteit
              </span>
              <span className="tabular-nums text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">
                  {driver.free_spots} vrij
                </strong>{" "}
                / {occupiedSpots} bezet ({totalCapacity} totaal)
              </span>
            </div>

            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full bg-[var(--status-available)]"
                style={{ width: `${freePercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--status-available)]" />
                Vrij ({driver.free_spots})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)]" />
                Bezet ({occupiedSpots})
              </span>
            </div>
          </div>

          {/* Flat Key/Value Metadata Grid */}
          <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)] text-[13px]">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">
                Kenteken oprijwagen
              </span>
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {driver.truck_plate
                  ? formatLicensePlate(driver.truck_plate)
                  : "Niet opgegeven"}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">
                Max. gewicht / plek
              </span>
              <span className="font-medium tabular-nums text-[var(--text-primary)]">
                {String(driver.max_weight_kg).replace(
                  /\B(?=(\d{3})+(?!\d))/g,
                  "."
                )}{" "}
                kg
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">Type trailer</span>
              <span className="font-medium text-[var(--text-primary)]">
                {TRAILER_TYPE_LABELS[driver.trailer_type]}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[var(--text-secondary)]">Lier</span>
              <span className="font-medium text-[var(--text-primary)]">
                {driver.has_winch ? "Aanwezig" : "Niet aanwezig"}
              </span>
            </div>
          </div>

          {driver.note && (
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                Opmerking chauffeur
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-primary)]">
                {driver.note}
              </p>
            </div>
          )}

          {showOfferButton && (
            <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
              Contactgegevens van de transporteur worden na het matchen van een
              rit automatisch gedeeld in het ritdossier.
            </p>
          )}
        </div>

        {/* Footer CTA — alleen voor autobedrijven */}
        {showOfferButton && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <Link
              href={`/shipments/new?driver=${encodeURIComponent(
                driver.id
              )}&from=${encodeURIComponent(
                driver.current_label
              )}&to=${encodeURIComponent(driver.destination_label ?? "")}`}
              className="flex min-h-[44px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Rit aanbieden
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

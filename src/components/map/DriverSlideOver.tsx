"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  Clock,
  Lock,
  MapPin,
  Phone,
  Scale,
  Send,
  Truck,
  X,
} from "lucide-react";
import { TRAILER_TYPE_LABELS, type LiveDriver } from "@/components/lib/types";

interface DriverSlideOverProps {
  driver: LiveDriver | null;
  onClose: () => void;
}

function formatExpiryCountdown(expiresAt: string): {
  label: string;
  expiringSoon: boolean;
} {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) {
    return { label: "Verlopen", expiringSoon: true };
  }
  const totalHours = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  if (totalHours >= 24) {
    const days = Math.floor(totalHours / 24);
    const remH = totalHours % 24;
    return { label: `Nog ${days}d ${remH}u geldig`, expiringSoon: false };
  }
  return {
    label: `Nog ${totalHours}u ${mins}m geldig`,
    expiringSoon: totalHours < 3,
  };
}

export function DriverSlideOver({ driver, onClose }: DriverSlideOverProps) {
  const [showContactInfo, setShowContactInfo] = useState(false);

  useEffect(() => {
    setShowContactInfo(false);
  }, [driver?.id]);

  useEffect(() => {
    if (!driver) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [driver, onClose]);

  if (!driver) return null;

  const expiry = formatExpiryCountdown(driver.expires_at);

  return (
    <div
      className="fixed inset-x-0 bottom-16 z-50 md:inset-y-0 md:left-auto md:right-0 md:bottom-0 md:top-16 md:w-[410px]"
      role="dialog"
      aria-label={`Details van ${driver.company_name}`}
    >
      <div className="flex max-h-[78vh] md:max-h-full md:h-full flex-col overflow-hidden rounded-t-[14px] md:rounded-none border-t md:border-t-0 md:border-l border-[#263554] bg-[#111B2E] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#263554] p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                Beschikbaar
              </span>
              {driver.is_demo && (
                <span className="rounded-full border border-[#263554] bg-[#1A2742] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8]">
                  Demo
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                  expiry.expiringSoon ? "text-[#F59E0B]" : "text-[#94A3B8]"
                }`}
              >
                <Clock className="h-3 w-3" />
                {expiry.label}
              </span>
            </div>

            <h2 className="mt-2 truncate text-lg font-bold text-[#F8FAFC]">
              {driver.company_name}
            </h2>
            <p className="text-sm text-[#94A3B8]">
              Chauffeur: <span className="text-[#F8FAFC]">{driver.driver_name}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Sluit chauffeurspaneel"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#263554] bg-[#1A2742] text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Route Block */}
          <div className="rounded-[14px] border border-[#263554] bg-[#0B1220] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              Huidige locatie → Richting
            </div>
            <div className="mt-2.5 flex items-center gap-2.5">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F8FAFC]">
                  <MapPin className="h-4 w-4 shrink-0 text-[#10B981]" />
                  <span className="truncate">{driver.current_label}</span>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#F97316]" />
              <div className="flex-1 min-w-0 text-right">
                <div className="truncate text-sm font-semibold text-[#F8FAFC]">
                  {driver.destination_label || "Flexibel / Europa"}
                </div>
              </div>
            </div>
          </div>

          {/* 4 Key Capacity Specs */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[10px] border border-[#263554] bg-[#1A2742]/60 p-3.5">
              <div className="text-[11px] text-[#94A3B8]">Vrije plekken</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[#F97316]">
                {driver.free_spots}{" "}
                <span className="text-xs font-medium text-[#94A3B8]">
                  {driver.free_spots === 1 ? "auto" : "auto's"}
                </span>
              </div>
            </div>

            <div className="rounded-[10px] border border-[#263554] bg-[#1A2742]/60 p-3.5">
              <div className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
                <Scale className="h-3.5 w-3.5" />
                Max. gewicht / plek
              </div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[#F8FAFC]">
                {driver.max_weight_kg.toLocaleString("nl-NL")}{" "}
                <span className="text-xs font-medium text-[#94A3B8]">kg</span>
              </div>
            </div>

            <div className="rounded-[10px] border border-[#263554] bg-[#1A2742]/60 p-3.5">
              <div className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
                <Anchor className="h-3.5 w-3.5" />
                Lier (niet-rijdend)
              </div>
              <div
                className={`mt-1 text-sm font-semibold ${
                  driver.has_winch ? "text-[#10B981]" : "text-[#94A3B8]"
                }`}
              >
                {driver.has_winch ? "Lier aanwezig" : "Geen lier"}
              </div>
            </div>

            <div className="rounded-[10px] border border-[#263554] bg-[#1A2742]/60 p-3.5">
              <div className="flex items-center gap-1 text-[11px] text-[#94A3B8]">
                <Truck className="h-3.5 w-3.5" />
                Kenteken wagen
              </div>
              <div className="mt-1 text-sm font-bold tabular-nums tracking-wide text-[#F8FAFC]">
                {driver.truck_plate || "Op aanvraag"}
              </div>
            </div>
          </div>

          {/* Trailer type & Note */}
          <div className="rounded-[10px] border border-[#263554] bg-[#0B1220] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#94A3B8]">Type trailer</span>
              <span className="font-medium text-[#F8FAFC]">
                {TRAILER_TYPE_LABELS[driver.trailer_type]}
              </span>
            </div>
            {driver.note && (
              <div className="border-t border-[#263554] pt-2">
                <div className="text-[11px] text-[#94A3B8]">
                  Opmerking chauffeur
                </div>
                <p className="mt-0.5 text-sm text-[#F8FAFC]">{driver.note}</p>
              </div>
            )}
          </div>

          {/* Privacy-safe Contact Info Disclosure */}
          {showContactInfo && (
            <div className="rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-4 text-xs text-[#F8FAFC] space-y-2">
              <div className="flex items-center gap-2 font-semibold text-[#F59E0B]">
                <Lock className="h-4 w-4" />
                Direct contact via rit-match (AVG-veilig)
              </div>
              <p className="leading-relaxed text-[#CBD5E1]">
                Om spam en misbruik te voorkomen worden telefoonnummers,
                e-mailadressen en KvK-gegevens nooit publiek op de kaart
                getoond. Bied direct een rit aan — zodra{" "}
                <strong>{driver.company_name}</strong> accepteert worden
                contactgegevens en de afhaalmachtiging automatisch vrijgegeven.
              </p>
            </div>
          )}
        </div>

        {/* Sticky Action Footer (48px+ touch targets) */}
        <div className="border-t border-[#263554] bg-[#0B1220]/90 p-4 space-y-2.5">
          <Link
            href={`/shipments/new?driver=${encodeURIComponent(driver.id)}&to=${encodeURIComponent(
              driver.destination_label ?? ""
            )}`}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C]"
          >
            <Send className="h-4 w-4" />
            Rit aanbieden
          </Link>

          <button
            type="button"
            onClick={() => setShowContactInfo((prev) => !prev)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-4 text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-[#233356]"
          >
            <Phone className="h-4 w-4 text-[#94A3B8]" />
            {showContactInfo ? "Verberg contactinfo" : "Contactgegevens"}
          </button>
        </div>
      </div>
    </div>
  );
}

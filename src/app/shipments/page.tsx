"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Anchor,
  ArrowRight,
  CarFront,
  Euro,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { DEMO_SHIPMENTS } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  SHIPMENT_STATUS_LABELS,
  type ShipmentRow,
  type ShipmentStatus,
} from "@/components/lib/types";

const STATUS_TABS: Array<{ key: ShipmentStatus | "all"; label: string }> = [
  { key: "all", label: "Alle" },
  { key: "open", label: "Open" },
  { key: "matched", label: "Gematcht" },
  { key: "loaded", label: "Geladen" },
  { key: "delivered", label: "Afgeleverd" },
  { key: "cancelled", label: "Geannuleerd" },
];

function statusBadgeStyle(status: ShipmentStatus): string {
  switch (status) {
    case "open":
      return "border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]";
    case "matched":
      return "border-sky-400/40 bg-sky-400/15 text-sky-300";
    case "loaded":
      return "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]";
    case "delivered":
      return "border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]";
    case "cancelled":
      return "border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444]";
  }
}

export default function ShipmentsPage() {
  const supabaseReady = isSupabaseConfigured();
  const [shipments, setShipments] = useState<ShipmentRow[]>(DEMO_SHIPMENTS);
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);
  const [loading, setLoading] = useState(supabaseReady);
  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | "all">("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const loadDemoFromSession = (): ShipmentRow[] => {
      if (typeof window === "undefined") return DEMO_SHIPMENTS;
      try {
        const raw = window.sessionStorage.getItem("eurodeck_demo_shipments");
        if (raw) {
          const parsed = JSON.parse(raw) as ShipmentRow[];
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // Ignore parse issues
      }
      return DEMO_SHIPMENTS;
    };

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setShipments(loadDemoFromSession());
      setIsDemoMode(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) {
            setShipments(loadDemoFromSession());
            setIsDemoMode(true);
            setLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from("shipments")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100);

        if (!cancelled) {
          if (!error && Array.isArray(data)) {
            setShipments(data);
            setIsDemoMode(false);
          } else {
            setShipments(loadDemoFromSession());
            setIsDemoMode(true);
          }
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setShipments(loadDemoFromSession());
          setIsDemoMode(true);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.reference_code} ${s.make} ${s.model} ${
          s.license_plate ?? ""
        } ${s.vin ?? ""} ${s.pickup_city} ${s.dropoff_city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shipments, statusFilter, search]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Transportopdrachten
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Volg de statusflow (open → matched → loaded → delivered), 6-foto
            checks en digitale CMR&apos;s per rit.
          </p>
        </div>

        <Link
          href="/shipments/new"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C]"
        >
          <Plus className="h-4 w-4" />
          Nieuwe rit plaatsen (30 sec)
        </Link>
      </div>

      {isDemoMode && (
        <div className="mt-4 flex items-center gap-2.5 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#F8FAFC]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            <strong>Demo-overzicht:</strong> Klik op een rit om de volledige
            6-foto check, afhaalmachtiging en digitale CMR-workflow te testen.
          </span>
        </div>
      )}

      {/* Filter Tabs + Search */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatusFilter(t.key)}
              className={`min-h-[40px] shrink-0 rounded-[10px] border px-3.5 text-xs font-semibold transition-colors ${
                statusFilter === t.key
                  ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                  : "border-[#263554] bg-[#111B2E] text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoek kenteken, merk, stad, ref..."
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-10 pr-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
          />
        </div>
      </div>

      {/* Shipments Grid */}
      {loading ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-[14px] border border-[#263554] bg-[#111B2E]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 rounded-[14px] border border-[#263554] bg-[#111B2E] p-10 text-center">
          <CarFront className="mx-auto h-10 w-10 text-[#94A3B8]" />
          <h2 className="mt-3 text-base font-semibold text-[#F8FAFC]">
            Geen ritten gevonden
          </h2>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Pas je zoekfilter aan of plaats direct een nieuwe transportopdracht.
          </p>
          <Link
            href="/shipments/new"
            className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white hover:bg-[#EA580C]"
          >
            <Plus className="h-4 w-4" />
            Nieuwe rit aanbieden
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {filtered.map((s) => {
            const displayPrice = s.agreed_price_eur ?? s.target_price_eur;
            return (
              <Link
                key={s.id}
                href={`/shipments/${encodeURIComponent(s.id)}`}
                className="group flex flex-col justify-between rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 transition-colors hover:border-[#F97316]/70 hover:bg-[#152138]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#1A2742] px-2 py-0.5 text-xs font-bold tabular-nums text-[#F8FAFC]">
                        {s.reference_code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeStyle(
                          s.status
                        )}`}
                      >
                        {SHIPMENT_STATUS_LABELS[s.status]}
                      </span>
                      {s.rdw_verified && (
                        <span className="rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-semibold text-[#10B981]">
                          RDW
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="inline-flex items-center gap-0.5 text-base font-bold tabular-nums text-[#F97316]">
                        <Euro className="h-4 w-4" />
                        {displayPrice != null
                          ? String(displayPrice).replace(
                              /\B(?=(\d{3})+(?!\d))/g,
                              "."
                            )
                          : "Bod"}
                      </div>
                      <div className="text-[10px] text-[#94A3B8]">
                        {s.agreed_price_eur != null
                          ? "Afgesproken"
                          : s.pricing_mode === "fixed"
                          ? "Vaste prijs"
                          : "Bieden"}
                      </div>
                    </div>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-[#F8FAFC] group-hover:text-[#F97316] transition-colors">
                    {s.make} {s.model}
                  </h2>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                    {s.license_plate && (
                      <span className="font-semibold tabular-nums text-[#CBD5E1]">
                        {s.vehicle_country} · {s.license_plate}
                      </span>
                    )}
                    {s.weight_kg != null && (
                      <span className="tabular-nums">{s.weight_kg} kg</span>
                    )}
                    <span>{s.is_running ? "Rijdend" : "Niet-rijdend"}</span>
                    {s.requires_winch && (
                      <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                        <Anchor className="h-3 w-3" /> Lier
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 rounded-[10px] border border-[#263554] bg-[#0B1220] px-3.5 py-2.5 text-xs font-medium text-[#F8FAFC]">
                  <span className="truncate">
                    {s.pickup_city}, {s.pickup_country}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#F97316]" />
                  <span className="truncate text-right">
                    {s.dropoff_city}, {s.dropoff_country}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Plus, Search } from "lucide-react";
import { DEMO_SHIPMENTS } from "@/components/lib/demo-data";
import { formatLicensePlate } from "@/components/lib/format-plate";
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
  { key: "matched", label: "Gematched" },
  { key: "loaded", label: "Geladen" },
  { key: "delivered", label: "Afgeleverd" },
];

function statusDotClass(status: ShipmentStatus): string {
  switch (status) {
    case "open":
      return "bg-[var(--accent-primary)]";
    case "matched":
      return "bg-[var(--text-secondary)]";
    case "loaded":
      return "bg-[var(--status-warning)]";
    case "delivered":
      return "bg-[var(--status-available)]";
    case "cancelled":
      return "bg-[var(--status-danger)]";
  }
}

export default function ShipmentsPage() {
  const supabaseReady = isSupabaseConfigured();
  const [shipments, setShipments] = useState<ShipmentRow[]>(() =>
    supabaseReady ? [] : DEMO_SHIPMENTS
  );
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
        // ignore
      }
      return DEMO_SHIPMENTS;
    };

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setShipments(loadDemoFromSession());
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
          setShipments(!error && Array.isArray(data) ? data : loadDemoFromSession());
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setShipments(loadDemoFromSession());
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

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const escapeCell = (val: string | number | null | undefined) => {
      const s = val == null ? "" : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = [
      "Referentie",
      "Datum",
      "Status",
      "Merk",
      "Model",
      "Kenteken",
      "VIN",
      "Gewicht (kg)",
      "Ophaalplaats",
      "Ophaalland",
      "Losplaats",
      "Losland",
      "Prijsmodus",
      "Bedrag (EUR)",
    ];
    const rows = filtered.map((s) => {
      const price = s.agreed_price_eur ?? s.target_price_eur ?? "";
      return [
        s.reference_code,
        s.created_at.slice(0, 10),
        SHIPMENT_STATUS_LABELS[s.status],
        s.make,
        s.model,
        s.license_plate
          ? formatLicensePlate(s.license_plate, s.vehicle_country)
          : "",
        s.vin ?? "",
        s.weight_kg ?? "",
        s.pickup_city,
        s.pickup_country,
        s.dropoff_city,
        s.dropoff_country,
        s.pricing_mode === "fixed" ? "Vast" : "Bieden",
        price,
      ]
        .map(escapeCell)
        .join(";");
    });
    const csv = "\uFEFF" + [header.map(escapeCell).join(";"), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eurodeck-ritten-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Ritten
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Overzicht van transportopdrachten, statussen en dossiers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <Download className="h-4 w-4 text-[var(--text-secondary)]" />
              Exporteer CSV
            </button>
          )}
          <Link
            href="/shipments/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" />
            Nieuwe rit
          </Link>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setStatusFilter(t.key)}
              className={`h-8 shrink-0 rounded-[8px] border px-3 text-[12px] font-medium transition-colors ${
                statusFilter === t.key
                  ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoek referentie, kenteken, stad..."
            className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between p-4">
              <div className="h-4 w-48 animate-pulse rounded bg-[var(--bg-elevated)]" />
              <div className="h-4 w-24 animate-pulse rounded bg-[var(--bg-elevated)]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
          <p className="text-[14px] font-medium text-[var(--text-primary)]">
            Geen ritten gevonden
          </p>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
            Pas uw filter aan of maak een nieuwe transportopdracht aan.
          </p>
          <Link
            href="/shipments/new"
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nieuwe rit
          </Link>
        </div>
      ) : (
        <>
          {/* Desktop Enterprise Table */}
          <div className="hidden md:block overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Referentie</th>
                  <th className="px-4 py-2.5">Voertuig</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5 text-right">Prijs</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((s) => {
                  const price = s.agreed_price_eur ?? s.target_price_eur;
                  return (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-[var(--bg-elevated)]/60"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-[var(--text-primary)]">
                        {s.reference_code}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {s.make} {s.model}
                        </div>
                        <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                          {s.license_plate
                            ? `${s.vehicle_country} · ${formatLicensePlate(
                                s.license_plate,
                                s.vehicle_country
                              )}`
                            : s.vin || s.vehicle_country}
                          {s.weight_kg ? ` · ${s.weight_kg} kg` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span>
                            {s.pickup_city} ({s.pickup_country})
                          </span>
                          <ArrowRight className="h-3 w-3 text-[var(--text-secondary)]" />
                          <span>
                            {s.dropoff_city} ({s.dropoff_country})
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {price != null ? `€${price}` : "Op bod"}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {s.pricing_mode === "fixed" ? "Vast" : "Bieden"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusDotClass(
                              s.status
                            )}`}
                          />
                          {SHIPMENT_STATUS_LABELS[s.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/shipments/${encodeURIComponent(s.id)}`}
                          className="inline-flex h-8 items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                        >
                          Openen
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="space-y-2.5 md:hidden">
            {filtered.map((s) => {
              const price = s.agreed_price_eur ?? s.target_price_eur;
              return (
                <Link
                  key={s.id}
                  href={`/shipments/${encodeURIComponent(s.id)}`}
                  className="block rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                      {s.reference_code}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${statusDotClass(
                          s.status
                        )}`}
                      />
                      {SHIPMENT_STATUS_LABELS[s.status]}
                    </span>
                  </div>
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {s.make} {s.model}
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1 truncate">
                      {s.pickup_city} <ArrowRight className="h-3 w-3" />{" "}
                      {s.dropoff_city}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--text-primary)]">
                      {price != null ? `€${price}` : "Op bod"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

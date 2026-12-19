"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Anchor,
  ArrowRight,
  Filter,
  List,
  Map as MapIcon,
  Radio,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Truck,
} from "lucide-react";
import { DEMO_DRIVERS } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  TRAILER_TYPE_LABELS,
  type LiveDriver,
  type TrailerType,
} from "@/components/lib/types";
import {
  EuropeMapCanvas,
  type MapBounds,
} from "@/components/map/EuropeMapCanvas";
import { DriverSlideOver } from "@/components/map/DriverSlideOver";

const REGION_PRESETS = ["Alle", "NL", "DE", "BE", "FR", "LU", "PL"];

function formatKg(val: number): string {
  return String(Math.round(val)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export default function MapPage() {
  const supabaseReady = isSupabaseConfigured();

  const [drivers, setDrivers] = useState<LiveDriver[]>(DEMO_DRIVERS);
  const [dataSource, setDataSource] = useState<"live" | "demo">(
    supabaseReady ? "live" : "demo"
  );
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [loading, setLoading] = useState(false);

  // Filters
  const [minSpots, setMinSpots] = useState<number>(1);
  const [minWeightKg, setMinWeightKg] = useState<number>(0);
  const [requireWinch, setRequireWinch] = useState<boolean>(false);
  const [regionQuery, setRegionQuery] = useState<string>("");
  const [trailerFilter, setTrailerFilter] = useState<TrailerType | "all">("all");
  const [bounds, setBounds] = useState<MapBounds>({
    minLat: 34.0,
    minLng: -12.0,
    maxLat: 71.0,
    maxLng: 40.0,
  });

  // UI states
  const [selectedDriver, setSelectedDriver] = useState<LiveDriver | null>(null);
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [clientNowMs, setClientNowMs] = useState<number | null>(null);

  useEffect(() => {
    setClientNowMs(Date.now());
  }, []);

  const fetchDrivers = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setDrivers(DEMO_DRIVERS);
      setDataSource("demo");
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("get_live_drivers", {
        min_lat: bounds.minLat,
        min_lng: bounds.minLng,
        max_lat: bounds.maxLat,
        max_lng: bounds.maxLng,
        min_spots: minSpots,
        min_weight_kg: minWeightKg,
        require_winch: requireWinch,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        setDrivers(data as LiveDriver[]);
        setDataSource("live");
      } else {
        // Fallback to demo drivers if not signed in yet (get_live_drivers checks auth.uid())
        setDrivers(DEMO_DRIVERS);
        setDataSource("demo");
      }
    } catch {
      setDrivers(DEMO_DRIVERS);
      setDataSource("demo");
    } finally {
      setLoading(false);
    }
  }, [bounds, minSpots, minWeightKg, requireWinch]);

  useEffect(() => {
    fetchDrivers();
  }, [fetchDrivers]);

  // Supabase Realtime subscription on public.driver_availability
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel("driver-availability-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "driver_availability",
        },
        () => {
          fetchDrivers();
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchDrivers]);

  // Client-side filter refinement (applies identically to both live RPC and demo data)
  const filteredDrivers = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();

    return drivers.filter((d) => {
      if (clientNowMs !== null && new Date(d.expires_at).getTime() <= clientNowMs) {
        return false;
      }
      if (d.free_spots < minSpots) return false;
      if (d.max_weight_kg < minWeightKg) return false;
      if (requireWinch && !d.has_winch) return false;
      if (trailerFilter !== "all" && d.trailer_type !== trailerFilter)
        return false;
      if (q) {
        const haystack = `${d.destination_label ?? ""} ${d.current_label} ${
          d.company_name
        } ${d.note ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [drivers, clientNowMs, minSpots, minWeightKg, requireWinch, regionQuery, trailerFilter]);

  const demoCount = useMemo(
    () => filteredDrivers.filter((d) => d.is_demo).length,
    [filteredDrivers]
  );

  const hasActiveFilters =
    minSpots > 1 ||
    minWeightKg > 0 ||
    requireWinch ||
    regionQuery.trim() !== "" ||
    trailerFilter !== "all";

  const resetFilters = () => {
    setMinSpots(1);
    setMinWeightKg(0);
    setRequireWinch(false);
    setRegionQuery("");
    setTrailerFilter("all");
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden bg-[#0B1220]">
      {/* Filter Bar */}
      <section
        aria-label="Kaartfilters"
        className="z-20 border-b border-[#263554] bg-[#111B2E] px-4 py-3"
      >
        {/* Top Row (Always visible on mobile & desktop) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#263554] bg-[#0B1220] px-3 py-1 text-xs font-semibold text-[#F8FAFC] tabular-nums">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              {filteredDrivers.length}{" "}
              {filteredDrivers.length === 1 ? "chauffeur" : "chauffeurs"}
            </div>

            {demoCount > 0 && (
              <span className="rounded-full border border-[#263554] bg-[#1A2742] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8]">
                {dataSource === "demo"
                  ? "Demo-chauffeurs"
                  : `incl. ${demoCount} Demo`}
              </span>
            )}

            {realtimeConnected && (
              <span className="hidden lg:inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
                <Radio className="h-3.5 w-3.5" />
                Realtime
              </span>
            )}
          </div>

          {/* Mobile View Toggle & Filter Drawer Trigger */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border px-3 text-xs font-semibold ${
                hasActiveFilters || mobileFiltersOpen
                  ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                  : "border-[#263554] bg-[#1A2742] text-[#F8FAFC]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </button>

            <div className="flex overflow-hidden rounded-[10px] border border-[#263554] bg-[#0B1220] p-0.5">
              <button
                type="button"
                onClick={() => setMobileView("map")}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2.5 text-xs font-semibold ${
                  mobileView === "map"
                    ? "bg-[#1A2742] text-[#F97316]"
                    : "text-[#94A3B8]"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Kaart
              </button>
              <button
                type="button"
                onClick={() => setMobileView("list")}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2.5 text-xs font-semibold ${
                  mobileView === "list"
                    ? "bg-[#1A2742] text-[#F97316]"
                    : "text-[#94A3B8]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Lijst
              </button>
            </div>
          </div>

          {/* Desktop Filter Controls */}
          <div className="hidden md:flex flex-1 flex-wrap items-center justify-end gap-2.5">
            {/* Region search */}
            <div className="relative min-w-[200px] max-w-[260px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={regionQuery}
                onChange={(e) => setRegionQuery(e.target.value)}
                placeholder="Rijdt naar regio (bijv. NL, München)"
                className="h-10 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/70 focus:border-[#F97316] focus:outline-none"
              />
            </div>

            {/* Free spots 1-8 */}
            <label className="flex items-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 h-10 text-xs text-[#94A3B8]">
              <span>Plekken:</span>
              <select
                value={minSpots}
                onChange={(e) => setMinSpots(Number(e.target.value))}
                className="bg-transparent font-semibold tabular-nums text-[#F8FAFC] focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n} className="bg-[#111B2E]">
                    {n}+
                  </option>
                ))}
              </select>
            </label>

            {/* Min weight */}
            <label className="flex items-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 h-10 text-xs text-[#94A3B8]">
              <span>Min. kg:</span>
              <select
                value={minWeightKg}
                onChange={(e) => setMinWeightKg(Number(e.target.value))}
                className="bg-transparent font-semibold tabular-nums text-[#F8FAFC] focus:outline-none"
              >
                <option value={0} className="bg-[#111B2E]">
                  Alle
                </option>
                <option value={1800} className="bg-[#111B2E]">
                  1.800 kg
                </option>
                <option value={2200} className="bg-[#111B2E]">
                  2.200 kg
                </option>
                <option value={2500} className="bg-[#111B2E]">
                  2.500 kg
                </option>
                <option value={2800} className="bg-[#111B2E]">
                  2.800 kg
                </option>
                <option value={3000} className="bg-[#111B2E]">
                  3.000+ kg
                </option>
              </select>
            </label>

            {/* Trailer type */}
            <select
              aria-label="Filter op trailertype"
              value={trailerFilter}
              onChange={(e) =>
                setTrailerFilter(e.target.value as TrailerType | "all")
              }
              className="h-10 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-xs font-medium text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
            >
              <option value="all" className="bg-[#111B2E]">
                Alle trailers
              </option>
              {(Object.keys(TRAILER_TYPE_LABELS) as TrailerType[]).map((t) => (
                <option key={t} value={t} className="bg-[#111B2E]">
                  {TRAILER_TYPE_LABELS[t]}
                </option>
              ))}
            </select>

            {/* Winch required toggle */}
            <button
              type="button"
              onClick={() => setRequireWinch((v) => !v)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-xs font-semibold transition-colors ${
                requireWinch
                  ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                  : "border-[#263554] bg-[#1A2742] text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <Anchor className="h-3.5 w-3.5" />
              Lier verplicht
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-10 items-center gap-1 rounded-[10px] border border-[#263554] bg-[#0B1220] px-3 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Mobile Expandable Filter Panel */}
        {mobileFiltersOpen && (
          <div className="mt-3 space-y-3 border-t border-[#263554] pt-3 md:hidden">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={regionQuery}
                onChange={(e) => setRegionQuery(e.target.value)}
                placeholder="Rijdt naar regio of stad..."
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-9 pr-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REGION_PRESETS.map((reg) => {
                const active =
                  (reg === "Alle" && regionQuery === "") ||
                  regionQuery.toUpperCase() === reg;
                return (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setRegionQuery(reg === "Alle" ? "" : reg)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      active
                        ? "bg-[#F97316] text-white"
                        : "bg-[#1A2742] text-[#94A3B8]"
                    }`}
                  >
                    {reg}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                Vrije plekken
                <select
                  value={minSpots}
                  onChange={(e) => setMinSpots(Number(e.target.value))}
                  className="h-11 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm font-semibold tabular-nums text-[#F8FAFC]"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n} className="bg-[#111B2E]">
                      Min. {n} {n === 1 ? "plek" : "plekken"}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] text-[#94A3B8]">
                Min. laadgewicht
                <select
                  value={minWeightKg}
                  onChange={(e) => setMinWeightKg(Number(e.target.value))}
                  className="h-11 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm font-semibold tabular-nums text-[#F8FAFC]"
                >
                  <option value={0} className="bg-[#111B2E]">
                    Alle gewichten
                  </option>
                  <option value={2000} className="bg-[#111B2E]">
                    2.000+ kg
                  </option>
                  <option value={2500} className="bg-[#111B2E]">
                    2.500+ kg
                  </option>
                  <option value={2800} className="bg-[#111B2E]">
                    2.800+ kg
                  </option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRequireWinch((v) => !v)}
                className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[10px] border text-xs font-semibold ${
                  requireWinch
                    ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                    : "border-[#263554] bg-[#1A2742] text-[#F8FAFC]"
                }`}
              >
                <Anchor className="h-4 w-4" />
                Lier verplicht
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-[#263554] bg-[#0B1220] px-4 text-xs font-medium text-[#94A3B8]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Main Split Area: Sidebar List (desktop) + Fullscreen Europe Map */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Driver List Sidebar (Desktop always visible; Mobile visible when mobileView === 'list') */}
        <aside
          className={`${
            mobileView === "list" ? "flex w-full" : "hidden md:flex md:w-[340px] lg:w-[370px]"
          } shrink-0 flex-col border-r border-[#263554] bg-[#0B1220] overflow-y-auto`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#263554] bg-[#0B1220]/95 px-4 py-2.5 backdrop-blur-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Live beschikbaarheid
            </span>
            {loading && (
              <span className="text-[11px] text-[#F97316]">Vernieuwen...</span>
            )}
          </div>

          {filteredDrivers.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#263554] bg-[#111B2E] text-[#94A3B8]">
                <Filter className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-[#F8FAFC]">
                Geen chauffeurs binnen je filters
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                Verruim het aantal plekken, laadgewicht of de bestemmingsregio
                om beschikbare transporteurs in Europa te zien.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[#F97316] px-4 text-xs font-semibold text-white hover:bg-[#EA580C]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Filters resetten
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#263554]/70">
              {filteredDrivers.map((driver) => {
                const isSelected = selectedDriver?.id === driver.id;
                return (
                  <li key={driver.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDriver(driver);
                        if (mobileView === "list") setMobileView("map");
                      }}
                      className={`w-full p-4 text-left transition-colors ${
                        isSelected
                          ? "bg-[#1A2742] border-l-2 border-l-[#F97316]"
                          : "hover:bg-[#111B2E]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-[#F8FAFC]">
                              {driver.company_name}
                            </span>
                            {driver.is_demo && (
                              <span className="shrink-0 rounded bg-[#1A2742] border border-[#263554] px-1.5 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                                Demo
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-[#94A3B8]">
                            <span className="truncate text-[#F8FAFC]">
                              {driver.current_label}
                            </span>
                            {driver.destination_label && (
                              <>
                                <ArrowRight className="h-3 w-3 shrink-0 text-[#F97316]" />
                                <span className="truncate">
                                  {driver.destination_label}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <span className="shrink-0 rounded-[8px] bg-[#10B981]/15 px-2 py-1 text-xs font-bold tabular-nums text-[#10B981]">
                          {driver.free_spots}p
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#94A3B8]">
                        <span className="tabular-nums">
                          Max {formatKg(driver.max_weight_kg)} kg
                        </span>
                        <span>•</span>
                        <span>
                          {driver.has_winch ? "Met lier" : "Geen lier"}
                        </span>
                        {driver.truck_plate && (
                          <>
                            <span>•</span>
                            <span className="tabular-nums font-medium text-[#CBD5E1]">
                              {driver.truck_plate}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Map Canvas Container */}
        <div
          className={`relative flex-1 ${
            mobileView === "list" ? "hidden md:block" : "block"
          }`}
        >
          <EuropeMapCanvas
            drivers={filteredDrivers}
            selectedDriverId={selectedDriver?.id ?? null}
            onSelectDriver={(driver) => setSelectedDriver(driver)}
            onBoundsChange={setBounds}
          />

          {/* Map Empty State Overlay (when filters match 0 drivers) */}
          {filteredDrivers.length === 0 && (
            <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#0B1220]/70 p-4 backdrop-blur-[2px]">
              <div className="max-w-sm rounded-[14px] border border-[#263554] bg-[#111B2E] p-6 text-center shadow-2xl">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[10px] bg-[#1A2742] text-[#F97316]">
                  <Truck className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-bold text-[#F8FAFC]">
                  Geen beschikbare chauffeurs gevonden
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                  Met de huidige filtercombinatie zijn er geen actieve pins op
                  de Europa-kaart. Reset je filters om alle actieve
                  transporteurs te zien.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-xs font-semibold text-white hover:bg-[#EA580C]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Alle filters resetten
                </button>
              </div>
            </div>
          )}

          {/* Slide-over Driver Card */}
          <DriverSlideOver
            driver={selectedDriver}
            onClose={() => setSelectedDriver(null)}
          />
        </div>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, List, Map as MapIcon, RotateCcw, Search } from "lucide-react";
import { DEMO_DRIVERS } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  TRAILER_TYPE_LABELS,
  type LiveDriver,
} from "@/components/lib/types";
import { DriverSlideOver } from "@/components/map/DriverSlideOver";
import {
  EuropeMapCanvas,
  type MapBounds,
} from "@/components/map/EuropeMapCanvas";

function formatKg(val: number): string {
  return String(Math.round(val)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatShortExpiry(expiresAt: string, nowMs: number | null): string {
  if (nowMs === null) return "";
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) return "Verlopen";
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours >= 24) return `${Math.floor(hours / 24)}d`;
  return `${hours}u`;
}

export default function MapPage() {
  const supabaseReady = isSupabaseConfigured();

  const [drivers, setDrivers] = useState<LiveDriver[]>(() =>
    supabaseReady ? [] : DEMO_DRIVERS
  );
  const [loading, setLoading] = useState(supabaseReady);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<LiveDriver | null>(null);
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [clientNowMs, setClientNowMs] = useState<number | null>(null);

  // Filters
  const [minSpots, setMinSpots] = useState<number>(1);
  const [minWeightKg, setMinWeightKg] = useState<number>(0);
  const [requireWinch, setRequireWinch] = useState<boolean>(false);
  const [hideDemos, setHideDemos] = useState<boolean>(false);
  const [regionQuery, setRegionQuery] = useState<string>("");
  const [bounds, setBounds] = useState<MapBounds>({
    minLat: 34.0,
    minLng: -12.0,
    maxLat: 71.0,
    maxLng: 40.0,
  });

  useEffect(() => {
    setClientNowMs(Date.now());
    try {
      if (window.localStorage.getItem("eurodeck-hide-demos") === "1") {
        setHideDemos(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleHideDemos = () => {
    setHideDemos((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("eurodeck-hide-demos", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Debounce map movements: a click on a driver pans/fits the map, which fires
  // `moveend`. Only refetch once the map has come to rest.
  const boundsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleBoundsChange = useCallback((next: MapBounds) => {
    if (boundsTimerRef.current) clearTimeout(boundsTimerRef.current);
    boundsTimerRef.current = setTimeout(() => setBounds(next), 300);
  }, []);
  useEffect(
    () => () => {
      if (boundsTimerRef.current) clearTimeout(boundsTimerRef.current);
    },
    []
  );

  // Skeletons only on the very first load; later refetches update the list in place.
  const hasLoadedRef = useRef(false);

  const fetchDrivers = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setDrivers(DEMO_DRIVERS);
      setLoading(false);
      return;
    }

    if (!hasLoadedRef.current) setLoading(true);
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

      if (!error && Array.isArray(data)) {
        setDrivers(data as LiveDriver[]);
        setLoadError(null);
      } else {
        setDrivers([]);
        setLoadError("Kon chauffeurs niet laden. Probeer het later opnieuw.");
      }
    } catch {
      setDrivers([]);
      setLoadError("Kon chauffeurs niet laden. Probeer het later opnieuw.");
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  }, [bounds, minSpots, minWeightKg, requireWinch]);

  // Latest fetchDrivers for the Realtime handler, so we subscribe only once.
  const fetchDriversRef = useRef(fetchDrivers);
  useEffect(() => {
    fetchDriversRef.current = fetchDrivers;
  }, [fetchDrivers]);

  useEffect(() => {
    void fetchDrivers();
  }, [fetchDrivers]);

  // Live Supabase Realtime subscription on driver_availability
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
          void fetchDriversRef.current();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const hasDemoDrivers = useMemo(
    () => drivers.some((d) => d.is_demo),
    [drivers]
  );

  const filteredDrivers = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    return drivers.filter((d) => {
      if (hideDemos && d.is_demo) return false;
      if (
        clientNowMs !== null &&
        new Date(d.expires_at).getTime() <= clientNowMs
      ) {
        return false;
      }
      if (d.free_spots < minSpots) return false;
      if (d.max_weight_kg < minWeightKg) return false;
      if (requireWinch && !d.has_winch) return false;
      if (q) {
        const hay = `${d.current_label} ${d.destination_label ?? ""} ${
          d.company_name
        } ${d.note ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    drivers,
    hideDemos,
    clientNowMs,
    minSpots,
    minWeightKg,
    requireWinch,
    regionQuery,
  ]);

  const hasFilters =
    minSpots > 1 ||
    minWeightKg > 0 ||
    requireWinch ||
    hideDemos ||
    regionQuery.trim() !== "";

  const resetFilters = () => {
    setMinSpots(1);
    setMinWeightKg(0);
    setRequireWinch(false);
    setHideDemos(false);
    try {
      window.localStorage.setItem("eurodeck-hide-demos", "0");
    } catch {
      // ignore
    }
    setRegionQuery("");
  };

  const handleSelectDriver = useCallback((driver: LiveDriver | null) => {
    setSelectedDriver(driver);
  }, []);

  return (
    <div className="relative flex h-[calc(100vh-3.25rem-3.75rem)] md:h-screen flex-col md:flex-row overflow-hidden bg-[var(--bg-canvas)]">
      {/* Mobile View Switcher Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 md:hidden">
        <span className="text-[12px] font-medium tabular-nums text-[var(--text-secondary)]">
          {filteredDrivers.length} chauffeurs
        </span>
        <div className="grid grid-cols-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
          <button
            type="button"
            onClick={() => setMobileView("map")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-medium ${
              mobileView === "map"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Kaart
          </button>
          <button
            type="button"
            onClick={() => setMobileView("list")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12px] font-medium ${
              mobileView === "list"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Lijst
          </button>
        </div>
      </div>

      {/* Left 350px Scrollable List & Filter Panel */}
      <aside
        className={`${
          mobileView === "list" ? "flex w-full flex-1" : "hidden"
        } md:flex md:w-[350px] md:flex-none shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden`}
      >
        {/* Header + Compact Filters */}
        <div className="border-b border-[var(--border-subtle)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h1 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Chauffeurs
            </h1>
            <div className="flex items-center gap-2">
              <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                {filteredDrivers.length} actief
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={regionQuery}
              onChange={(e) => setRegionQuery(e.target.value)}
              placeholder="Zoek regio, stad of vervoerder..."
              className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* Compact Filter Row: Min spots, Min weight, Winch */}
          <div className="grid grid-cols-3 gap-1.5">
            <select
              aria-label="Minimaal vrije plekken"
              value={minSpots}
              onChange={(e) => setMinSpots(Number(e.target.value))}
              className="h-8 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[11px] font-medium tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n}+ vrij
                </option>
              ))}
            </select>

            <select
              aria-label="Minimaal laadgewicht"
              value={minWeightKg}
              onChange={(e) => setMinWeightKg(Number(e.target.value))}
              className="h-8 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[11px] font-medium tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value={0}>Alle kg</option>
              <option value={2000}>2.000+ kg</option>
              <option value={2500}>2.500+ kg</option>
              <option value={2800}>2.800+ kg</option>
              <option value={3000}>3.000+ kg</option>
            </select>

            <button
              type="button"
              onClick={() => setRequireWinch((v) => !v)}
              className={`h-8 rounded-[8px] border px-2 text-[11px] font-medium transition-colors ${
                requireWinch
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Met lier
            </button>
          </div>

          {hasDemoDrivers && (
            <div className="flex items-center justify-between pt-0.5 text-[11px]">
              <span className="text-[var(--text-secondary)]">
                Alleen echte transporteurs tonen
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={hideDemos}
                onClick={toggleHideDemos}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  hideDemos
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    hideDemos ? "translate-x-4" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          )}
        </div>

        {/* Driver List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="p-3.5 space-y-2">
                  <div className="h-4 w-40 animate-pulse rounded bg-[var(--bg-elevated)]" />
                  <div className="h-3 w-56 animate-pulse rounded bg-[var(--bg-elevated)]" />
                  <div className="h-3 w-32 animate-pulse rounded bg-[var(--bg-elevated)]" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <p className="text-[13px] font-medium text-[var(--status-danger)]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void fetchDrivers()}
                className="mt-4 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
              >
                Opnieuw proberen
              </button>
            </div>
          ) : filteredDrivers.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {hasFilters
                  ? "Geen chauffeurs gevonden"
                  : "Geen chauffeurs in dit gebied"}
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                {hasFilters
                  ? "Verruim het aantal vrije plekken, gewicht of de regiofilter."
                  : "Zoom uit of schuif de kaart om chauffeurs elders in Europa te zien."}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 h-9 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  Filters resetten
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {filteredDrivers.map((driver) => {
                const isSelected = selectedDriver?.id === driver.id;
                const expiryShort = formatShortExpiry(
                  driver.expires_at,
                  clientNowMs
                );

                return (
                  <li key={driver.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDriver(driver);
                        if (mobileView === "list") setMobileView("map");
                      }}
                      className={`w-full px-3.5 py-3 text-left transition-colors ${
                        isSelected
                          ? "bg-[var(--bg-elevated)] border-l-2 border-l-[var(--accent-primary)]"
                          : "hover:bg-[var(--bg-elevated)]/60 border-l-2 border-l-transparent"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {driver.company_name}
                          </span>
                          {driver.is_demo && (
                            <span className="shrink-0 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                              Demo
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-available)]" />
                          {driver.free_spots} vrij
                        </span>
                      </div>

                      <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[var(--text-primary)]">
                        <span className="truncate">{driver.current_label}</span>
                        {driver.destination_label && (
                          <>
                            <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-secondary)]" />
                            <span className="truncate text-[var(--text-secondary)]">
                              {driver.destination_label}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                        <span>{TRAILER_TYPE_LABELS[driver.trailer_type]}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {formatKg(driver.max_weight_kg)} kg
                        </span>
                        {expiryShort && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">
                              nog {expiryShort}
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
        </div>
      </aside>

      {/* Right Fullscreen Map */}
      <div
        className={`relative flex-1 min-w-0 ${
          mobileView === "list" ? "hidden md:block" : "block"
        }`}
      >
        <EuropeMapCanvas
          drivers={filteredDrivers}
          selectedDriverId={selectedDriver?.id ?? null}
          onSelectDriver={handleSelectDriver}
          onBoundsChange={handleBoundsChange}
        />

        <DriverSlideOver
          driver={selectedDriver}
          onClose={() => setSelectedDriver(null)}
        />
      </div>
    </div>
  );
}

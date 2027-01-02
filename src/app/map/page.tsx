"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  List,
  Map as MapIcon,
  RotateCcw,
  Search,
} from "lucide-react";
import { VerificationBanner } from "@/components/auth/VerificationBanner";
import { DEMO_DRIVERS } from "@/components/lib/demo-data";
import { formatTripDates } from "@/components/lib/format-trip-dates";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  TRAILER_TYPE_LABELS,
  type LiveDriver,
  type OpenDealer,
  type OpenShipment,
  type UserRole,
} from "@/components/lib/types";
import { DealerSlideOver } from "@/components/map/DealerSlideOver";
import { DriverSlideOver } from "@/components/map/DriverSlideOver";
import {
  EuropeMapCanvas,
  type MapBounds,
} from "@/components/map/EuropeMapCanvas";
import { ROLE_LABELS } from "@/lib/roles";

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

  // Role & verification state — bepaalt welke kaartlaag geladen wordt
  const [userRole, setUserRole] = useState<UserRole | null>(() =>
    supabaseReady ? null : "dealer"
  );
  const [userIsVerified, setUserIsVerified] = useState<boolean | null>(() =>
    supabaseReady ? null : true
  );
  const [roleError, setRoleError] = useState<string | null>(null);

  // Driver layer state (standaard voor autobedrijven; optioneel voor transporteurs)
  const [drivers, setDrivers] = useState<LiveDriver[]>(() =>
    supabaseReady ? [] : DEMO_DRIVERS
  );
  const [driversLoading, setDriversLoading] = useState(false);
  const [driversError, setDriversError] = useState<string | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<LiveDriver | null>(null);

  // Open dealer layer state (uitsluitend voor geverifieerde transporteurs)
  const [openDealers, setOpenDealers] = useState<OpenDealer[]>([]);
  const [openShipments, setOpenShipments] = useState<OpenShipment[]>([]);
  const [dealersLoading, setDealersLoading] = useState(false);
  const [dealersError, setDealersError] = useState<string | null>(null);
  const [selectedDealerPinId, setSelectedDealerPinId] = useState<string | null>(
    null
  );

  // Transporter controls: schakelaar "Andere transporteurs tonen" staat standaard UIT
  const [showOtherDrivers, setShowOtherDrivers] = useState(false);
  const [transporterListTab, setTransporterListTab] = useState<
    "dealers" | "drivers"
  >("dealers");

  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [clientNowMs, setClientNowMs] = useState<number | null>(null);

  // Filters
  const [minSpots, setMinSpots] = useState<number>(1);
  const [minWeightKg, setMinWeightKg] = useState<number>(0);
  const [requireWinch, setRequireWinch] = useState<boolean>(false);
  const [hideDemos, setHideDemos] = useState<boolean>(false);
  const [regionQuery, setRegionQuery] = useState<string>("");
  const [dealerQuery, setDealerQuery] = useState<string>("");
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

  // 1. Laad rol en verificatiestatus van de ingelogde gebruiker
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let cancelled = false;
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) {
            setRoleError("Log opnieuw in om de kaart te bekijken.");
          }
          return;
        }
        const { data: prof, error } = await supabase
          .from("profiles")
          .select("role, is_verified")
          .eq("id", user.id)
          .single();
        if (cancelled) return;
        if (error || !prof) {
          setRoleError("Kon profielgegevens niet laden. Probeer het opnieuw.");
          return;
        }
        const resolvedRole: UserRole =
          prof.role === "transporter" ? "transporter" : "dealer";
        const resolvedVerified = Boolean(prof.is_verified);
        if (resolvedVerified) {
          if (resolvedRole === "dealer") {
            setDriversLoading(true);
          } else {
            setDealersLoading(true);
          }
        }
        setUserRole(resolvedRole);
        setUserIsVerified(resolvedVerified);
        setRoleError(null);
      } catch {
        if (!cancelled) {
          setRoleError("Kon profielgegevens niet laden. Probeer het opnieuw.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const shouldLoadDrivers =
    userIsVerified === true &&
    (userRole === "dealer" ||
      (userRole === "transporter" && showOtherDrivers));
  const shouldLoadDealers =
    userRole === "transporter" && userIsVerified === true && supabaseReady;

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

  // Debounce map movements so panning/fitting doesn't flicker the list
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

  // 2. Fetch live drivers (voor autobedrijf, of transporteur met schakelaar AAN)
  const hasLoadedDriversRef = useRef(false);

  const fetchDrivers = useCallback(async () => {
    if (!shouldLoadDrivers) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setDrivers(DEMO_DRIVERS);
      setDriversLoading(false);
      return;
    }

    if (!hasLoadedDriversRef.current) setDriversLoading(true);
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
        setDriversError(null);
      } else {
        setDrivers([]);
        setDriversError(
          "Kon transporteurs niet laden. Probeer het later opnieuw."
        );
      }
    } catch {
      setDrivers([]);
      setDriversError(
        "Kon transporteurs niet laden. Probeer het later opnieuw."
      );
    } finally {
      hasLoadedDriversRef.current = true;
      setDriversLoading(false);
    }
  }, [shouldLoadDrivers, bounds, minSpots, minWeightKg, requireWinch]);

  const fetchDriversRef = useRef(fetchDrivers);
  useEffect(() => {
    fetchDriversRef.current = fetchDrivers;
  }, [fetchDrivers]);

  useEffect(() => {
    if (!shouldLoadDrivers) {
      setDrivers([]);
      setSelectedDriver(null);
      setDriversError(null);
      hasLoadedDriversRef.current = false;
      return;
    }
    void fetchDrivers();
  }, [shouldLoadDrivers, fetchDrivers]);

  // Live Supabase Realtime op driver_availability alleen wanneer transporteurs getoond worden
  useEffect(() => {
    if (!shouldLoadDrivers) return;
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
  }, [shouldLoadDrivers]);

  // 3. Fetch open dealers + open shipments (uitsluitend geverifieerde transporteur)
  const hasLoadedDealersRef = useRef(false);
  const fetchingDealersRef = useRef(false);

  const fetchOpenDealers = useCallback(async () => {
    if (!shouldLoadDealers) return;
    if (fetchingDealersRef.current) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    fetchingDealersRef.current = true;
    if (!hasLoadedDealersRef.current) setDealersLoading(true);
    try {
      const [dealersRes, shipmentsRes] = await Promise.all([
        supabase.rpc("get_open_dealers"),
        supabase.rpc("get_open_shipments", { p_limit: 500 }),
      ]);

      if (dealersRes.error || !Array.isArray(dealersRes.data)) {
        setOpenDealers([]);
        setDealersError(
          "Kon autobedrijven met open ritten niet laden. Probeer het later opnieuw."
        );
      } else {
        setOpenDealers(dealersRes.data as OpenDealer[]);
        setDealersError(null);
      }

      if (!shipmentsRes.error && Array.isArray(shipmentsRes.data)) {
        setOpenShipments(shipmentsRes.data as OpenShipment[]);
      }
    } catch {
      setOpenDealers([]);
      setDealersError(
        "Kon autobedrijven met open ritten niet laden. Probeer het later opnieuw."
      );
    } finally {
      hasLoadedDealersRef.current = true;
      fetchingDealersRef.current = false;
      setDealersLoading(false);
    }
  }, [shouldLoadDealers]);

  const fetchOpenDealersRef = useRef(fetchOpenDealers);
  useEffect(() => {
    fetchOpenDealersRef.current = fetchOpenDealers;
  }, [fetchOpenDealers]);

  useEffect(() => {
    if (!shouldLoadDealers) return;
    void fetchOpenDealers();
  }, [shouldLoadDealers, fetchOpenDealers]);

  // Geen realtime op ritten: ververs autobedrijven + open ritten zodra het venster weer focus krijgt
  useEffect(() => {
    if (!shouldLoadDealers) return;

    const handleFocus = () => {
      void fetchOpenDealersRef.current();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchOpenDealersRef.current();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [shouldLoadDealers]);

  const hasDemoDrivers = useMemo(
    () => drivers.some((d) => d.is_demo),
    [drivers]
  );

  const filteredDrivers = useMemo(() => {
    if (!shouldLoadDrivers) return [];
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
    shouldLoadDrivers,
    drivers,
    hideDemos,
    clientNowMs,
    minSpots,
    minWeightKg,
    requireWinch,
    regionQuery,
  ]);

  const filteredDealers = useMemo(() => {
    if (userRole !== "transporter" || !userIsVerified) return [];
    const q = dealerQuery.trim().toLowerCase();
    if (!q) return openDealers;
    return openDealers.filter((d) => {
      const hay = `${d.company_name ?? ROLE_LABELS.dealer} ${d.pickup_city} ${
        d.pickup_country
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [userRole, userIsVerified, openDealers, dealerQuery]);

  const selectedDealer = useMemo(
    () =>
      selectedDealerPinId
        ? openDealers.find((d) => d.pin_id === selectedDealerPinId) ?? null
        : null,
    [openDealers, selectedDealerPinId]
  );

  const hasDriverFilters =
    minSpots > 1 ||
    minWeightKg > 0 ||
    requireWinch ||
    hideDemos ||
    regionQuery.trim() !== "";

  const resetDriverFilters = () => {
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
    if (driver) setSelectedDealerPinId(null);
    setSelectedDriver(driver);
  }, []);

  const handleSelectDealer = useCallback((dealer: OpenDealer | null) => {
    if (dealer) setSelectedDriver(null);
    setSelectedDealerPinId(dealer?.pin_id ?? null);
  }, []);

  const toggleOtherDrivers = () => {
    setShowOtherDrivers((prev) => {
      const next = !prev;
      if (!next) {
        setTransporterListTab("dealers");
        setSelectedDriver(null);
      }
      return next;
    });
  };

  const mobileCountLabel =
    userRole === "transporter"
      ? userIsVerified
        ? `${filteredDealers.length} autobedrijven${
            showOtherDrivers ? ` · ${filteredDrivers.length} transporteurs` : ""
          }`
        : showOtherDrivers
        ? `${filteredDrivers.length} transporteurs`
        : "Kaart"
      : userRole === "dealer"
      ? `${filteredDrivers.length} transporteurs`
      : "Laden...";

  const isUnverifiedAccount = supabaseReady && userIsVerified === false;
  const showDriverList =
    !isUnverifiedAccount &&
    (userRole === "dealer" ||
      (userRole === "transporter" &&
        showOtherDrivers &&
        transporterListTab === "drivers"));

  return (
    <div className="relative flex h-[calc(100vh-3.25rem-3.75rem)] md:h-screen flex-col md:flex-row overflow-hidden bg-[var(--bg-canvas)]">
      {/* Mobile View Switcher Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 md:hidden">
        <span className="truncate text-[12px] font-medium tabular-nums text-[var(--text-secondary)]">
          {mobileCountLabel}
        </span>
        <div className="grid shrink-0 grid-cols-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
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
        {/* Role still loading */}
        {userRole === null ? (
          roleError ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-[13px] font-medium text-[var(--status-danger)]">
                {roleError}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] p-3.5 space-y-3">
              <div className="h-5 w-32 animate-pulse rounded bg-[var(--bg-elevated)]" />
              <div className="h-9 w-full animate-pulse rounded-[8px] bg-[var(--bg-elevated)]" />
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="pt-3 space-y-2">
                  <div className="h-4 w-40 animate-pulse rounded bg-[var(--bg-elevated)]" />
                  <div className="h-3 w-52 animate-pulse rounded bg-[var(--bg-elevated)]" />
                </div>
              ))}
            </div>
          )
        ) : (
          <>
            {/* Header + Role-specific Filters */}
            <div className="border-b border-[var(--border-subtle)] p-3.5 space-y-2.5">
              {userRole === "transporter" ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h1 className="text-[14px] font-semibold text-[var(--text-primary)]">
                        Kaart
                      </h1>
                      {userIsVerified && (
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Locatie bij benadering
                        </p>
                      )}
                    </div>
                    {userIsVerified && (
                      <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                        {filteredDealers.length}{" "}
                        {filteredDealers.length === 1
                          ? "autobedrijf"
                          : "autobedrijven"}
                      </span>
                    )}
                  </div>

                  {/* Schakelaar: Andere transporteurs tonen (standaard UIT, alleen na goedkeuring) */}
                  {userIsVerified && (
                    <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[12px]">
                      <span className="text-[var(--text-primary)]">
                        Andere transporteurs tonen
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showOtherDrivers}
                        onClick={toggleOtherDrivers}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          showOtherDrivers
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            showOtherDrivers ? "translate-x-4" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  {userIsVerified && showOtherDrivers && (
                    <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setTransporterListTab("dealers")}
                        className={`h-7 rounded-[6px] transition-colors ${
                          transporterListTab === "dealers"
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Autobedrijven ({filteredDealers.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTransporterListTab("drivers")}
                        className={`h-7 rounded-[6px] transition-colors ${
                          transporterListTab === "drivers"
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Transporteurs ({filteredDrivers.length})
                      </button>
                    </div>
                  )}

                  {transporterListTab === "dealers" && userIsVerified && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                      <input
                        type="text"
                        value={dealerQuery}
                        onChange={(e) => setDealerQuery(e.target.value)}
                        placeholder="Zoek autobedrijf of plaats..."
                        className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between">
                  <h1 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Transporteurs
                  </h1>
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                      {filteredDrivers.length} actief
                    </span>
                    {hasDriverFilters && (
                      <button
                        type="button"
                        onClick={resetDriverFilters}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Driver filters (altijd voor autobedrijf; bij transporteur alleen op tab Transporteurs) */}
              {showDriverList && (
                <>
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
                </>
              )}
            </div>

            {/* List Body */}
            <div className="flex-1 overflow-y-auto">
              {isUnverifiedAccount ? (
                <div className="p-4">
                  <VerificationBanner
                    role={userRole}
                    compact
                    pendingDetail={
                      userRole === "transporter"
                        ? "Daarna ziet u autobedrijven met open ritten."
                        : "Daarna ziet u beschikbare transporteurs op de kaart."
                    }
                  />
                </div>
              ) : showDriverList ? (
                /* Transporteurslijst */
                driversLoading ? (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="p-3.5 space-y-2">
                        <div className="h-4 w-40 animate-pulse rounded bg-[var(--bg-elevated)]" />
                        <div className="h-3 w-56 animate-pulse rounded bg-[var(--bg-elevated)]" />
                        <div className="h-3 w-32 animate-pulse rounded bg-[var(--bg-elevated)]" />
                      </div>
                    ))}
                  </div>
                ) : driversError ? (
                  <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                    <p className="text-[13px] font-medium text-[var(--status-danger)]">
                      {driversError}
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
                      {hasDriverFilters
                        ? "Geen transporteurs gevonden"
                        : "Geen transporteurs in dit gebied"}
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      {hasDriverFilters
                        ? "Verruim het aantal vrije plekken, gewicht of de regiofilter."
                        : "Zoom uit of schuif de kaart om transporteurs elders in Europa te zien."}
                    </p>
                    {hasDriverFilters && (
                      <button
                        type="button"
                        onClick={resetDriverFilters}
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
                      const tripDatesLabel = formatTripDates(
                        driver.departure_date,
                        driver.arrival_date
                      );

                      return (
                        <li key={driver.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDealerPinId(null);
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
                              <span className="truncate">
                                {driver.current_label}
                              </span>
                              {driver.destination_label && (
                                <>
                                  <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-secondary)]" />
                                  <span className="truncate text-[var(--text-secondary)]">
                                    {driver.destination_label}
                                  </span>
                                </>
                              )}
                            </div>

                            {tripDatesLabel && (
                              <div className="mt-1 text-[11px] font-medium tabular-nums text-[var(--text-primary)]">
                                {tripDatesLabel}
                              </div>
                            )}

                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                              <span>
                                {TRAILER_TYPE_LABELS[driver.trailer_type]}
                              </span>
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
                )
              ) : !userIsVerified ? (
                /* Niet-geverifieerde transporteur */
                <div className="p-5">
                  <div className="rounded-[10px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-4 text-[13px] leading-relaxed text-[var(--status-warning)]">
                    Uw account wordt gecontroleerd. Daarna ziet u autobedrijven
                    met open ritten.
                  </div>
                </div>
              ) : dealersLoading ? (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="p-3.5 space-y-2">
                      <div className="h-4 w-44 animate-pulse rounded bg-[var(--bg-elevated)]" />
                      <div className="h-3 w-32 animate-pulse rounded bg-[var(--bg-elevated)]" />
                    </div>
                  ))}
                </div>
              ) : dealersError ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <p className="text-[13px] font-medium text-[var(--status-danger)]">
                    {dealersError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchOpenDealers()}
                    className="mt-4 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                  >
                    Opnieuw proberen
                  </button>
                </div>
              ) : filteredDealers.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    {dealerQuery.trim()
                      ? "Geen autobedrijven gevonden"
                      : "Geen open ritten op dit moment"}
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                    {dealerQuery.trim()
                      ? "Pas uw zoekterm aan om alle openstaande locaties te zien."
                      : "Zodra autobedrijven ritten plaatsen, verschijnen ze hier op de kaart."}
                  </p>
                  {dealerQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setDealerQuery("")}
                      className="mt-4 h-9 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                    >
                      Zoekopdracht wissen
                    </button>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {filteredDealers.map((dealer) => {
                    const isSelected = selectedDealerPinId === dealer.pin_id;
                    const displayName =
                      dealer.company_name ?? ROLE_LABELS.dealer;

                    return (
                      <li key={dealer.pin_id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDriver(null);
                            setSelectedDealerPinId(dealer.pin_id);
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
                              <Building2
                                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                                strokeWidth={1.75}
                              />
                              <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                                {displayName}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                              {dealer.open_count}{" "}
                              {dealer.open_count === 1 ? "rit" : "ritten"}
                            </span>
                          </div>

                          <div className="mt-1 flex items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
                            <span className="truncate">
                              {dealer.pickup_city} ({dealer.pickup_country})
                            </span>
                            <span className="shrink-0 text-[11px]">
                              Locatie bij benadering
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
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
          dealers={filteredDealers}
          selectedDealerPinId={selectedDealerPinId}
          onSelectDealer={handleSelectDealer}
          onBoundsChange={handleBoundsChange}
        />

        <DriverSlideOver
          driver={selectedDriver}
          showOfferButton={userRole === "dealer"}
          onClose={() => setSelectedDriver(null)}
        />

        <DealerSlideOver
          dealer={selectedDealer}
          openShipments={openShipments}
          loadingShipments={dealersLoading}
          onRefresh={() => void fetchOpenDealers()}
          onClose={() => setSelectedDealerPinId(null)}
        />
      </div>
    </div>
  );
}

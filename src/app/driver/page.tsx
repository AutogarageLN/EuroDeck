"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Anchor,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crosshair,
  Euro,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Route,
  Scale,
  Sparkles,
  Truck,
} from "lucide-react";
import { DEMO_ROUTE_SHIPMENTS } from "@/components/lib/demo-data";
import {
  EUROPE_CITIES,
  haversineKm,
  reverseGeocodeCity,
} from "@/components/lib/europe-cities";
import {
  getMapboxToken,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  TRAILER_TYPE_LABELS,
  type RouteShipment,
  type TrailerType,
} from "@/components/lib/types";
import { expiresAtFromHours, toEwktPoint } from "@/lib/validation";

type DriverTab = "availability" | "route_shipments";
type DurationHours = 12 | 24 | 48;

const WEIGHT_PRESETS = [2000, 2400, 2800, 3200];
const RADIUS_OPTIONS = [
  { label: "15 km", meters: 15000 },
  { label: "30 km", meters: 30000 },
  { label: "50 km", meters: 50000 },
  { label: "100 km", meters: 100000 },
];

export default function DriverPage() {
  const supabaseReady = isSupabaseConfigured();
  const mapboxToken = getMapboxToken();

  const [activeTab, setActiveTab] = useState<DriverTab>("availability");
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);

  // Availability state
  const [availabilityId, setAvailabilityId] = useState<string | null>(null);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [currentLabel, setCurrentLabel] = useState<string>("Eindhoven, NL");
  const [currentCoords, setCurrentCoords] = useState<{
    lat: number;
    lng: number;
  }>({ lat: 51.4416, lng: 5.4697 });

  const [destinationLabel, setDestinationLabel] =
    useState<string>("Düsseldorf, DE");
  const [destinationCoords, setDestinationCoords] = useState<{
    lat: number;
    lng: number;
  } | null>({ lat: 51.2277, lng: 6.7735 });

  const [freeSpots, setFreeSpots] = useState<number>(2);
  const [maxWeightKg, setMaxWeightKg] = useState<number>(2600);
  const [trailerType, setTrailerType] = useState<TrailerType>("double_deck");
  const [hasWinch, setHasWinch] = useState<boolean>(true);
  const [truckPlate, setTruckPlate] = useState<string>("V-123-AB");
  const [note, setNote] = useState<string>("");
  const [durationHours, setDurationHours] = useState<DurationHours>(24);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    setExpiresAt(new Date(Date.now() + 24 * 3600 * 1000).toISOString());
  }, []);

  // GPS & Save feedback
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Route shipments tab state
  const [radiusMeters, setRadiusMeters] = useState<number>(30000);
  const [routeShipments, setRouteShipments] = useState<RouteShipment[]>(
    DEMO_ROUTE_SHIPMENTS
  );
  const [shipmentsAreDemo, setShipmentsAreDemo] = useState(true);
  const [loadingShipments, setLoadingShipments] = useState(false);
  const [acceptedDemoIds, setAcceptedDemoIds] = useState<string[]>([]);

  // Load existing real availability if authenticated transporter
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setIsDemoMode(true);
      return;
    }

    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (!cancelled) setIsDemoMode(true);
        return;
      }

      if (!cancelled) setIsDemoMode(false);

      const { data } = await supabase
        .from("driver_availability")
        .select("*")
        .eq("driver_id", user.id)
        .eq("is_demo", false)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!cancelled && data) {
        setAvailabilityId(data.id);
        setIsActive(Boolean(data.is_active));
        setCurrentLabel(data.current_label || "Eindhoven, NL");
        if (data.destination_label) setDestinationLabel(data.destination_label);
        setFreeSpots(data.free_spots ?? 1);
        setMaxWeightKg(data.max_weight_kg ?? 2500);
        setTrailerType((data.trailer_type as TrailerType) ?? "single_deck");
        setHasWinch(Boolean(data.has_winch));
        setTruckPlate(data.truck_plate ?? "");
        setNote(data.note ?? "");
        if (data.expires_at) setExpiresAt(data.expires_at);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch open shipments along route via PostGIS RPC (with clean demo fallback)
  const fetchRouteShipments = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || isDemoMode) {
      setRouteShipments(DEMO_ROUTE_SHIPMENTS);
      setShipmentsAreDemo(true);
      return;
    }

    setLoadingShipments(true);
    try {
      const dest = destinationCoords ?? {
        lat: currentCoords.lat + 0.05,
        lng: currentCoords.lng + 0.05,
      };
      const routeGeoJson = JSON.stringify({
        type: "LineString",
        coordinates: [
          [currentCoords.lng, currentCoords.lat],
          [dest.lng, dest.lat],
        ],
      });

      const { data, error } = await supabase.rpc("find_shipments_along_route", {
        route_geojson: routeGeoJson,
        radius_meters: radiusMeters,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        setRouteShipments(data as RouteShipment[]);
        setShipmentsAreDemo(false);
      } else {
        setRouteShipments(DEMO_ROUTE_SHIPMENTS);
        setShipmentsAreDemo(true);
      }
    } catch {
      setRouteShipments(DEMO_ROUTE_SHIPMENTS);
      setShipmentsAreDemo(true);
    } finally {
      setLoadingShipments(false);
    }
  }, [currentCoords, destinationCoords, isDemoMode, radiusMeters]);

  useEffect(() => {
    if (activeTab === "route_shipments") {
      fetchRouteShipments();
    }
  }, [activeTab, fetchRouteShipments]);

  const estimatedDistanceKm = useMemo(() => {
    if (!destinationCoords) return null;
    return Math.round(
      haversineKm(
        currentCoords.lat,
        currentCoords.lng,
        destinationCoords.lat,
        destinationCoords.lng
      )
    );
  }, [currentCoords, destinationCoords]);

  const handleSelectCurrentCity = (label: string) => {
    setCurrentLabel(label);
    const match = EUROPE_CITIES.find((c) => c.label === label);
    if (match) {
      setCurrentCoords({ lat: match.lat, lng: match.lng });
    }
    setGpsMessage(null);
  };

  const handleSelectDestinationCity = (label: string) => {
    setDestinationLabel(label);
    if (!label) {
      setDestinationCoords(null);
      return;
    }
    const match = EUROPE_CITIES.find((c) => c.label === label);
    if (match) {
      setDestinationCoords({ lat: match.lat, lng: match.lng });
    }
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsMessage(
        "GPS is niet beschikbaar in deze browser. Kies handmatig een stad."
      );
      return;
    }

    setGpsLoading(true);
    setGpsMessage(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCurrentCoords({ lat, lng });
        const label = await reverseGeocodeCity(lat, lng, mapboxToken);
        setCurrentLabel(label);
        setGpsMessage(
          `GPS-locatie bepaald (${lat.toFixed(3)}, ${lng.toFixed(3)}) → ${label}`
        );
        setGpsLoading(false);
      },
      (err) => {
        setGpsMessage(
          err.code === err.PERMISSION_DENIED
            ? "Locatietoegang geweigerd. Selecteer handmatig een stad hieronder."
            : "Kon GPS-signaal niet uitlezen. Selecteer handmatig een stad."
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    const nextExpires = expiresAtFromHours(durationHours);
    setExpiresAt(nextExpires);

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        setFeedback({
          type: "success",
          text: isActive
            ? `Je staat nu ${durationHours} uur LIVE op de kaart vanaf ${currentLabel} (${freeSpots} ${
                freeSpots === 1 ? "plek" : "plekken"
              }) — Demo-modus.`
            : "Je beschikbaarheid is op pauze gezet (niet zichtbaar op de kaart) — Demo-modus.",
        });
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        throw new Error("Log eerst in als transporteur om live te gaan.");
      }

      const payload = {
        driver_id: user.id,
        is_demo: false,
        current_label: currentLabel.trim(),
        current_location: toEwktPoint(currentCoords.lat, currentCoords.lng),
        destination_label: destinationLabel.trim() || null,
        destination_location: destinationCoords
          ? toEwktPoint(destinationCoords.lat, destinationCoords.lng)
          : null,
        free_spots: freeSpots,
        max_weight_kg: maxWeightKg,
        trailer_type: trailerType,
        has_winch: hasWinch,
        truck_plate: truckPlate.trim().toUpperCase() || null,
        note: note.trim() || null,
        is_active: isActive,
        expires_at: nextExpires,
      };

      if (availabilityId) {
        const { error } = await supabase
          .from("driver_availability")
          .update(payload)
          .eq("id", availabilityId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("driver_availability")
          .insert(payload)
          .select("id")
          .single();
        if (error) throw error;
        if (data?.id) setAvailabilityId(data.id);
      }

      setFeedback({
        type: "success",
        text: isActive
          ? `Live op de Europa-kaart tot ${new Date(nextExpires).toLocaleTimeString(
              "nl-NL",
              { hour: "2-digit", minute: "2-digit" }
            )} (${durationHours}u).`
          : "Je pin is van de kaart gehaald.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Opslaan van beschikbaarheid mislukt.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptShipment = async (shipment: RouteShipment) => {
    setFeedback(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase || shipmentsAreDemo) {
      setAcceptedDemoIds((prev) => [...prev, shipment.id]);
      setFeedback({
        type: "success",
        text: `Rit ${shipment.reference_code} (${shipment.make} ${shipment.model}) geaccepteerd in Demo-modus.`,
      });
      return;
    }

    try {
      const { error } = await supabase.rpc("accept_fixed_shipment", {
        p_shipment_id: shipment.id,
      });
      if (error) throw error;
      setAcceptedDemoIds((prev) => [...prev, shipment.id]);
      setFeedback({
        type: "success",
        text: `Rit ${shipment.reference_code} definitief gematcht!`,
      });
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : "";
      const friendly = /verified/i.test(rawMsg)
        ? "Account nog niet geverifieerd. Alleen geverifieerde transporteurs kunnen vaste-prijs ritten direct accepteren."
        : rawMsg || "Kon rit niet accepteren (mogelijk al gematcht).";
      setFeedback({
        type: "error",
        text: friendly,
      });
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-5 lg:py-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC] sm:text-2xl">
            Chauffeur Cockpit
          </h1>
          <p className="text-xs text-[#94A3B8] sm:text-sm">
            Cabine-modus · Grote knoppen voor onderweg
          </p>
        </div>

        <Link
          href="/map"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#263554] bg-[#111B2E] px-3.5 text-xs font-semibold text-[#F8FAFC] hover:bg-[#1A2742]"
        >
          <MapPin className="h-4 w-4 text-[#F97316]" />
          Bekijk kaart
        </Link>
      </div>

      {/* Tab Switcher (min 48px height) */}
      <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-[12px] border border-[#263554] bg-[#111B2E] p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("availability")}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] text-sm font-semibold transition-colors ${
            activeTab === "availability"
              ? "bg-[#1A2742] text-[#F8FAFC] shadow-sm"
              : "text-[#94A3B8] hover:text-[#F8FAFC]"
          }`}
        >
          <Truck
            className={`h-4 w-4 ${
              activeTab === "availability" ? "text-[#F97316]" : ""
            }`}
          />
          Mijn plek op kaart
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("route_shipments")}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] text-sm font-semibold transition-colors ${
            activeTab === "route_shipments"
              ? "bg-[#1A2742] text-[#F8FAFC] shadow-sm"
              : "text-[#94A3B8] hover:text-[#F8FAFC]"
          }`}
        >
          <Route
            className={`h-4 w-4 ${
              activeTab === "route_shipments" ? "text-[#F97316]" : ""
            }`}
          />
          Open ritten op route
        </button>
      </div>

      {isDemoMode && (
        <div className="mt-4 flex items-center gap-2 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#F8FAFC]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            <strong>Demo-modus:</strong> Test alle chauffeur-functies vrij.
            Koppel Supabase voor live realtime updates naar{" "}
            <code className="text-[#F97316]">/map</code>.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`mt-4 flex items-start gap-2.5 rounded-[10px] border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#A7F3D0]"
              : "border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]"
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: AVAILABILITY FORM */}
      {activeTab === "availability" && (
        <form onSubmit={handleSaveAvailability} className="mt-5 space-y-4">
          {/* Oversized Live Availability Master Switch */}
          <button
            type="button"
            onClick={() => setIsActive((v) => !v)}
            role="switch"
            aria-checked={isActive}
            className={`flex min-h-[84px] w-full items-center justify-between gap-4 rounded-[14px] border p-5 text-left transition-all ${
              isActive
                ? "border-[#10B981]/60 bg-[#10B981]/10"
                : "border-[#263554] bg-[#111B2E]"
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`h-3 w-3 rounded-full ${
                    isActive
                      ? "bg-[#10B981] shadow-[0_0_12px_#10B981]"
                      : "bg-[#64748B]"
                  }`}
                />
                <span className="text-base font-bold text-[#F8FAFC]">
                  {isActive ? "Beschikbaar op kaart" : "Niet zichtbaar op kaart"}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                {isActive
                  ? `Zichtbaar voor handelaren · verloopt automatisch na ${durationHours}u`
                  : "Zet aan om lege plekken direct te tonen aan Europese handelaren"}
              </p>
            </div>

            <div
              className={`relative h-9 w-16 shrink-0 rounded-full transition-colors ${
                isActive ? "bg-[#10B981]" : "bg-[#263554]"
              }`}
            >
              <span
                className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-transform ${
                  isActive ? "translate-x-8" : "translate-x-1"
                }`}
              />
            </div>
          </button>

          {/* Route Card (Van -> Naar + GPS) */}
          <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                Locatie &amp; Route (van → naar)
              </h2>
              {estimatedDistanceKm != null && (
                <span className="rounded-full bg-[#1A2742] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#F97316]">
                  ~{estimatedDistanceKm} km hemelsbreed
                </span>
              )}
            </div>

            {/* GPS Button */}
            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsLoading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#F97316]/50 bg-[#F97316]/10 px-4 text-sm font-semibold text-[#F97316] transition-colors hover:bg-[#F97316]/20 disabled:opacity-50"
            >
              <Crosshair
                className={`h-4 w-4 ${gpsLoading ? "animate-spin" : ""}`}
              />
              {gpsLoading
                ? "GPS-locatie ophalen..."
                : "Bepaal huidige locatie via GPS"}
            </button>

            {gpsMessage && (
              <p className="rounded-[8px] bg-[#0B1220] px-3 py-2 text-xs text-[#94A3B8] tabular-nums">
                {gpsMessage}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Huidige stad (van)
                </label>
                <select
                  value={
                    EUROPE_CITIES.some((c) => c.label === currentLabel)
                      ? currentLabel
                      : ""
                  }
                  onChange={(e) => handleSelectCurrentCity(e.target.value)}
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm font-medium text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                >
                  {!EUROPE_CITIES.some((c) => c.label === currentLabel) && (
                    <option value="">{currentLabel} (GPS)</option>
                  )}
                  {EUROPE_CITIES.map((c) => (
                    <option key={c.label} value={c.label} className="bg-[#111B2E]">
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Eindbestemming (optioneel)
                </label>
                <select
                  value={destinationLabel}
                  onChange={(e) => handleSelectDestinationCity(e.target.value)}
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm font-medium text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                >
                  <option value="" className="bg-[#111B2E]">
                    Geen vaste bestemming (flexibel)
                  </option>
                  {EUROPE_CITIES.map((c) => (
                    <option key={c.label} value={c.label} className="bg-[#111B2E]">
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Capacity & Trailer Card */}
          <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-5">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Vrije plekken &amp; materieel
            </h2>

            {/* Free Spots Stepper (48px+ targets) */}
            <div className="flex items-center justify-between gap-4 rounded-[10px] border border-[#263554] bg-[#0B1220] p-3.5">
              <div>
                <div className="text-sm font-semibold text-[#F8FAFC]">
                  Aantal vrije plekken
                </div>
                <div className="text-xs text-[#94A3B8]">
                  Hoeveel auto&apos;s kun je extra laden?
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setFreeSpots((n) => Math.max(1, n - 1))}
                  aria-label="Minder plekken"
                  className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-[#263554] bg-[#1A2742] text-[#F8FAFC] active:scale-95"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-8 text-center text-2xl font-bold tabular-nums text-[#F97316]">
                  {freeSpots}
                </span>
                <button
                  type="button"
                  onClick={() => setFreeSpots((n) => Math.min(8, n + 1))}
                  aria-label="Meer plekken"
                  className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-[#263554] bg-[#1A2742] text-[#F8FAFC] active:scale-95"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Max Weight per Spot */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#94A3B8]">
                  Max. laadgewicht per plek (kg)
                </span>
                <span className="font-bold tabular-nums text-[#F8FAFC]">
                  {maxWeightKg.toLocaleString("nl-NL")} kg
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {WEIGHT_PRESETS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setMaxWeightKg(w)}
                    className={`min-h-[48px] rounded-[10px] border text-xs font-semibold tabular-nums transition-colors ${
                      maxWeightKg === w
                        ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                        : "border-[#263554] bg-[#1A2742] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {w.toLocaleString("nl-NL")}
                  </button>
                ))}
              </div>
            </div>

            {/* Trailer Type */}
            <div>
              <label className="mb-2 block text-xs font-medium text-[#94A3B8]">
                Type autotransporter
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(TRAILER_TYPE_LABELS) as TrailerType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTrailerType(t)}
                    className={`min-h-[48px] rounded-[10px] border px-3 text-xs font-semibold transition-colors ${
                      trailerType === t
                        ? "border-[#F97316] bg-[#F97316]/15 text-[#F8FAFC]"
                        : "border-[#263554] bg-[#1A2742] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {TRAILER_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {/* Winch Toggle */}
            <button
              type="button"
              onClick={() => setHasWinch((v) => !v)}
              className={`flex min-h-[54px] w-full items-center justify-between rounded-[10px] border px-4 transition-colors ${
                hasWinch
                  ? "border-[#10B981]/50 bg-[#10B981]/10"
                  : "border-[#263554] bg-[#0B1220]"
              }`}
            >
              <div className="flex items-center gap-2.5 text-left">
                <Anchor
                  className={`h-5 w-5 ${
                    hasWinch ? "text-[#10B981]" : "text-[#94A3B8]"
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-[#F8FAFC]">
                    Lier aanwezig
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">
                    Geschikt voor niet-rijdende / schadevoertuigen
                  </div>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  hasWinch
                    ? "bg-[#10B981] text-[#0B1220]"
                    : "bg-[#1A2742] text-[#94A3B8]"
                }`}
              >
                {hasWinch ? "JA" : "NEE"}
              </span>
            </button>

            {/* Plate & Note */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Kenteken oprijwagen
                </label>
                <input
                  type="text"
                  value={truckPlate}
                  onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
                  placeholder="V-123-AB"
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm font-semibold tabular-nums uppercase tracking-wide text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Korte opmerking (optioneel)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Bijv. terugweg A3, lage auto mogelijk"
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Expiry Duration Card (12u / 24u / 48u) */}
          <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <Clock className="h-4 w-4 text-[#F97316]" />
                Geldigheid op kaart
              </div>
              <span className="text-[11px] text-[#94A3B8] tabular-nums">
                Verloopt automatisch (geen dode pins)
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {([12, 24, 48] as DurationHours[]).map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => setDurationHours(hrs)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-[10px] border transition-colors ${
                    durationHours === hrs
                      ? "border-[#F97316] bg-[#F97316]/15 text-[#F8FAFC]"
                      : "border-[#263554] bg-[#1A2742] text-[#94A3B8] hover:text-[#F8FAFC]"
                  }`}
                >
                  <span className="text-base font-bold tabular-nums">
                    {hrs}u
                  </span>
                  <span className="text-[10px] opacity-80">
                    {hrs === 24 ? "Standaard" : hrs === 12 ? "Kort" : "Lang"}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Primary Save CTA (min 52px height) */}
          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-6 text-base font-bold text-white shadow-lg transition-colors hover:bg-[#EA580C] disabled:opacity-50"
          >
            <Navigation className="h-5 w-5" />
            {saving
              ? "Opslaan..."
              : isActive
              ? "Beschikbaarheid opslaan & live zetten"
              : "Status opslaan (offline)"}
          </button>

          {expiresAt && (
            <p className="text-center text-[11px] text-[#94A3B8] tabular-nums">
              Huidige vervaltijd:{" "}
              {new Date(expiresAt).toLocaleString("nl-NL", {
                weekday: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
        </form>
      )}

      {/* TAB 2: OPEN SHIPMENTS ALONG ROUTE */}
      {activeTab === "route_shipments" && (
        <section className="mt-5 space-y-4">
          {/* Corridor Header */}
          <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <span>{currentLabel}</span>
                <ArrowRight className="h-4 w-4 text-[#F97316]" />
                <span>{destinationLabel || "Regio rondom locatie"}</span>
              </div>
              {shipmentsAreDemo && (
                <span className="rounded-full border border-[#263554] bg-[#1A2742] px-2.5 py-0.5 text-[11px] font-medium text-[#94A3B8]">
                  Demo-ritten
                </span>
              )}
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-[#94A3B8]">
                Corridor-straal rondom route:
              </span>
              <div className="grid grid-cols-4 gap-2">
                {RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.meters}
                    type="button"
                    onClick={() => setRadiusMeters(opt.meters)}
                    className={`min-h-[42px] rounded-[8px] border px-2 text-xs font-semibold tabular-nums transition-colors ${
                      radiusMeters === opt.meters
                        ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                        : "border-[#263554] bg-[#1A2742] text-[#94A3B8]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Shipment Cards */}
          {loadingShipments ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-40 animate-pulse rounded-[14px] border border-[#263554] bg-[#111B2E]"
                />
              ))}
            </div>
          ) : routeShipments.length === 0 ? (
            <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-8 text-center">
              <p className="text-sm font-semibold text-[#F8FAFC]">
                Geen open ritten binnen {radiusMeters / 1000} km van je route
              </p>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Vergroot de corridor-straal naar 50 km of 100 km om meer
                retourvrachten te zien.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {routeShipments.map((s) => {
                const alreadyAccepted = acceptedDemoIds.includes(s.id);
                const needsWinchMismatch = s.requires_winch && !hasWinch;
                const overweight =
                  s.weight_kg != null && s.weight_kg > maxWeightKg;

                return (
                  <article
                    key={s.id}
                    className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#1A2742] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#94A3B8]">
                            {s.reference_code}
                          </span>
                          <span className="text-xs font-medium tabular-nums text-[#10B981]">
                            {(s.distance_m / 1000).toFixed(1)} km van route
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#F8FAFC]">
                          {s.make} {s.model}
                        </h3>
                      </div>

                      <div className="text-right">
                        <div className="inline-flex items-center gap-0.5 text-lg font-bold tabular-nums text-[#F97316]">
                          <Euro className="h-4 w-4" />
                          {s.target_price_eur != null
                            ? s.target_price_eur.toLocaleString("nl-NL")
                            : "Op bod"}
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {s.pricing_mode === "fixed"
                            ? "Vaste meeneemprijs"
                            : "Bieden toegestaan"}
                        </div>
                      </div>
                    </div>

                    {/* Route */}
                    <div className="flex items-center gap-2 rounded-[10px] border border-[#263554] bg-[#0B1220] px-3.5 py-2.5 text-sm font-medium text-[#F8FAFC]">
                      <span>
                        {s.pickup_city}, {s.pickup_country}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#F97316]" />
                      <span>
                        {s.dropoff_city}, {s.dropoff_country}
                      </span>
                    </div>

                    {/* Specs */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {s.weight_kg != null && (
                        <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#263554] bg-[#1A2742] px-2.5 py-1 tabular-nums text-[#F8FAFC]">
                          <Scale className="h-3.5 w-3.5 text-[#94A3B8]" />
                          {s.weight_kg.toLocaleString("nl-NL")} kg
                        </span>
                      )}
                      <span
                        className={`rounded-[8px] px-2.5 py-1 font-medium ${
                          s.is_running
                            ? "bg-[#10B981]/15 text-[#10B981]"
                            : "bg-[#F59E0B]/15 text-[#F59E0B]"
                        }`}
                      >
                        {s.is_running ? "Rijdend" : "Niet-rijdend"}
                      </span>
                      {s.requires_winch && (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#F59E0B]/15 px-2.5 py-1 font-medium text-[#F59E0B]">
                          <Anchor className="h-3.5 w-3.5" />
                          Lier verplicht
                        </span>
                      )}
                    </div>

                    {(needsWinchMismatch || overweight) && (
                      <div className="flex items-center gap-2 rounded-[8px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#F59E0B]">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                          {needsWinchMismatch
                            ? "Let op: deze rit vereist een lier (staat nu uit bij jouw wagen)."
                            : "Let op: voertuiggewicht overschrijdt je ingestelde max. kg/plek."}
                        </span>
                      </div>
                    )}

                    {/* Action Button (min 48px) */}
                    {s.pricing_mode === "fixed" ? (
                      <button
                        type="button"
                        disabled={alreadyAccepted}
                        onClick={() => handleAcceptShipment(s)}
                        className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] text-sm font-semibold transition-colors ${
                          alreadyAccepted
                            ? "bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/40 cursor-default"
                            : "bg-[#F97316] text-white hover:bg-[#EA580C]"
                        }`}
                      >
                        {alreadyAccepted
                          ? "Rit geaccepteerd"
                          : `Direct accepteren (€${s.target_price_eur ?? "-"})`}
                      </button>
                    ) : (
                      <Link
                        href={`/shipments/${encodeURIComponent(s.id)}`}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#F97316] bg-[#F97316]/15 text-sm font-semibold text-[#F97316] transition-colors hover:bg-[#F97316]/25"
                      >
                        Bod uitbrengen &amp; rit bekijken
                      </Link>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

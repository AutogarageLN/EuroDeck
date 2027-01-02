"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Crosshair, Minus, Plus } from "lucide-react";
import { VerificationBanner } from "@/components/auth/VerificationBanner";
import {
  DriverPlaceInput,
  type DriverPlaceSelection,
  type RememberLocationPayload,
} from "@/components/driver/DriverPlaceInput";
import { DEMO_ROUTE_SHIPMENTS } from "@/components/lib/demo-data";
import {
  EUROPE_CITIES,
  haversineKm,
  reverseGeocodeCity,
} from "@/components/lib/europe-cities";
import { formatVisibleUntilNl } from "@/components/lib/format-trip-dates";
import { notifyShipmentEvent } from "@/components/lib/notify-shipment";
import {
  getMapboxToken,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  TRAILER_TYPE_LABELS,
  type OpenShipment,
  type RouteShipment,
  type TrailerType,
} from "@/components/lib/types";
import { PwaInstallBanner } from "@/components/pwa/PwaInstallBanner";
import {
  geocodeAddress,
  parseGeographyPoint,
  roundForMap,
} from "@/lib/locations/geocode";
import {
  availabilityExpiresAt,
  toEwktPoint,
  tripDatesSchema,
} from "@/lib/validation";

type DriverTab = "availability" | "open_shipments";
type DurationHours = 12 | 24 | 48;
type OpenRouteShipment = Omit<RouteShipment, "distance_m"> & {
  distance_m: number | null;
};

const WEIGHT_PRESETS = [2000, 2400, 2800, 3200];

export default function DriverPage() {
  const supabaseReady = isSupabaseConfigured();
  const mapboxToken = getMapboxToken();

  const [activeTab, setActiveTab] = useState<DriverTab>("availability");
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);

  const [availabilityId, setAvailabilityId] = useState<string | null>(null);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [currentInputText, setCurrentInputText] = useState<string>(() =>
    supabaseReady ? "" : "Eindhoven, NL"
  );
  const [currentMapLabel, setCurrentMapLabel] = useState<string>(() =>
    supabaseReady ? "" : "Eindhoven, NL"
  );
  const [currentCoords, setCurrentCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(() => (supabaseReady ? null : { lat: 51.4416, lng: 5.4697 }));
  const [currentRemember, setCurrentRemember] =
    useState<RememberLocationPayload | null>(null);

  const [destinationInputText, setDestinationInputText] = useState<string>(() =>
    supabaseReady ? "" : "Düsseldorf, DE"
  );
  const [destinationMapLabel, setDestinationMapLabel] = useState<string>(() =>
    supabaseReady ? "" : "Düsseldorf, DE"
  );
  const [destinationCoords, setDestinationCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(() => (supabaseReady ? null : { lat: 51.2277, lng: 6.7735 }));
  const [destinationRemember, setDestinationRemember] =
    useState<RememberLocationPayload | null>(null);

  const [departureDate, setDepartureDate] = useState<string>("");
  const [arrivalDate, setArrivalDate] = useState<string>("");

  const [freeSpots, setFreeSpots] = useState<number>(() =>
    supabaseReady ? 1 : 2
  );
  const [maxWeightKg, setMaxWeightKg] = useState<number>(() =>
    supabaseReady ? 2400 : 2600
  );
  const [trailerType, setTrailerType] = useState<TrailerType>(() =>
    supabaseReady ? "single_deck" : "double_deck"
  );
  const [hasWinch, setHasWinch] = useState<boolean>(() => !supabaseReady);
  const [truckPlate, setTruckPlate] = useState<string>(() =>
    supabaseReady ? "" : "V-123-AB"
  );
  const [note, setNote] = useState<string>("");
  const [durationHours, setDurationHours] = useState<DurationHours>(24);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [routeShipments, setRouteShipments] = useState<OpenRouteShipment[]>(
    () => (supabaseReady ? [] : DEMO_ROUTE_SHIPMENTS)
  );
  const [shipmentsAreDemo, setShipmentsAreDemo] = useState(!supabaseReady);
  const [userIsVerified, setUserIsVerified] = useState<boolean | null>(() =>
    supabaseReady ? null : true
  );
  const [loadingShipments, setLoadingShipments] = useState(false);
  const [acceptedIds, setAcceptedIds] = useState<string[]>([]);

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
        if (!cancelled) {
          setIsDemoMode(false);
          setFeedback({
            type: "error",
            text: "Log opnieuw in om uw beschikbaarheid te beheren.",
          });
        }
        return;
      }

      if (!cancelled) setIsDemoMode(false);
      const [availRes, profRes] = await Promise.all([
        supabase
          .from("driver_availability")
          .select("*")
          .eq("driver_id", user.id)
          .eq("is_demo", false)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("is_verified")
          .eq("id", user.id)
          .single(),
      ]);

      if (!cancelled && profRes.data) {
        setUserIsVerified(Boolean(profRes.data.is_verified));
      }

      const data = availRes.data;
      if (!cancelled && data) {
        setAvailabilityId(data.id);
        setIsActive(Boolean(data.is_active));
        const loadedLabel = data.current_label || "";
        setCurrentInputText(loadedLabel);
        setCurrentMapLabel(loadedLabel);
        setCurrentCoords(parseGeographyPoint(data.current_location));
        setCurrentRemember(null);

        const loadedDest = data.destination_label || "";
        setDestinationInputText(loadedDest);
        setDestinationMapLabel(loadedDest);
        setDestinationCoords(parseGeographyPoint(data.destination_location));
        setDestinationRemember(null);

        // Datums van een afgelopen rit niet opnieuw op de kaart zetten.
        const lastDate = data.arrival_date ?? data.departure_date;
        if (lastDate && lastDate >= new Date().toLocaleDateString("sv-SE")) {
          setDepartureDate(data.departure_date ?? "");
          setArrivalDate(data.arrival_date ?? "");
        }
        setFreeSpots(data.free_spots ?? 1);
        setMaxWeightKg(data.max_weight_kg ?? 2400);
        setTrailerType((data.trailer_type as TrailerType) ?? "single_deck");
        setHasWinch(Boolean(data.has_winch));
        setTruckPlate(data.truck_plate ?? "");
        setNote(data.note ?? "");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const fetchRouteShipments = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || isDemoMode) {
      setRouteShipments(DEMO_ROUTE_SHIPMENTS);
      setShipmentsAreDemo(true);
      return;
    }

    setLoadingShipments(true);
    try {
      if (currentCoords) {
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
        const { data, error } = await supabase.rpc(
          "find_shipments_along_route",
          {
            route_geojson: routeGeoJson,
            radius_meters: 35000,
          }
        );
        if (!error && Array.isArray(data) && data.length > 0) {
          setRouteShipments(data as OpenRouteShipment[]);
          setShipmentsAreDemo(false);
          return;
        }
      }

      // Gebruik de RPC get_open_shipments (veilig vóór match & zonder misleidende 0.0 km)
      const { data: openData, error: openErr } = await supabase.rpc(
        "get_open_shipments",
        { p_limit: 50 }
      );

      if (!openErr && Array.isArray(openData)) {
        setRouteShipments(
          (openData as OpenShipment[]).map((s) => ({
            id: s.id,
            reference_code: s.reference_code,
            make: s.make,
            model: s.model,
            weight_kg: s.weight_kg,
            is_running: s.is_running,
            requires_winch: s.requires_winch,
            pickup_city: s.pickup_city,
            pickup_country: s.pickup_country,
            pickup_lat: currentCoords?.lat ?? 0,
            pickup_lng: currentCoords?.lng ?? 0,
            dropoff_city: s.dropoff_city,
            dropoff_country: s.dropoff_country,
            pricing_mode: s.pricing_mode,
            target_price_eur: s.target_price_eur,
            distance_m: null,
          }))
        );
        setShipmentsAreDemo(false);
      } else {
        setRouteShipments([]);
        setShipmentsAreDemo(false);
      }
    } catch {
      setRouteShipments([]);
      setShipmentsAreDemo(false);
    } finally {
      setLoadingShipments(false);
    }
  }, [currentCoords, destinationCoords, isDemoMode]);

  useEffect(() => {
    if (activeTab === "open_shipments") {
      void fetchRouteShipments();
    }
  }, [activeTab, fetchRouteShipments]);

  const distanceKm = useMemo(() => {
    if (!currentCoords || !destinationCoords) return null;
    return Math.round(
      haversineKm(
        currentCoords.lat,
        currentCoords.lng,
        destinationCoords.lat,
        destinationCoords.lng
      )
    );
  }, [currentCoords, destinationCoords]);

  const handleCurrentPlaceTextChange = (nextText: string) => {
    setCurrentInputText(nextText);
    setCurrentMapLabel("");
    setCurrentCoords(null);
    setCurrentRemember(null);
    setGpsNote(null);
  };

  const handleSelectCurrentPlace = (sel: DriverPlaceSelection) => {
    setCurrentInputText(sel.displayText);
    setCurrentMapLabel(sel.mapLabel);
    setCurrentCoords(sel.coords);
    setCurrentRemember(sel.remember);
    setGpsNote(null);
  };

  const handleDestinationPlaceTextChange = (nextText: string) => {
    setDestinationInputText(nextText);
    setDestinationMapLabel("");
    setDestinationCoords(null);
    setDestinationRemember(null);
  };

  const handleSelectDestinationPlace = (sel: DriverPlaceSelection) => {
    setDestinationInputText(sel.displayText);
    setDestinationMapLabel(sel.mapLabel);
    setDestinationCoords(sel.coords);
    setDestinationRemember(sel.remember);
  };

  const handleUseGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsNote("GPS niet beschikbaar. Typ handmatig een plaats of adres in.");
      return;
    }
    setGpsLoading(true);
    setGpsNote(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCurrentCoords({ lat, lng });
        const label = await reverseGeocodeCity(lat, lng, mapboxToken);
        setCurrentInputText(label);
        setCurrentMapLabel(label);
        // GPS-punten worden niet in het adresboek onthouden
        setCurrentRemember(null);
        setGpsNote(`Locatie bijgewerkt: ${label}`);
        setGpsLoading(false);
      },
      () => {
        setGpsNote(
          "Locatietoegang geweigerd. Typ handmatig een plaats of adres in."
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const canSaveAvailability = Boolean(
    (currentCoords && currentMapLabel.trim()) ||
      currentInputText.trim().length >= 2
  );

  // Pas na het laden berekenen: de pagina wordt vooraf gebouwd, met een andere klok en tijdzone.
  const [previewExpiresAt, setPreviewExpiresAt] = useState<string | null>(null);
  useEffect(() => {
    setPreviewExpiresAt(
      availabilityExpiresAt({
        hours: durationHours,
        departure_date: departureDate || null,
        arrival_date: arrivalDate || null,
      })
    );
  }, [durationHours, departureDate, arrivalDate]);

  const resolveTypedPlace = async (
    rawText: string,
    /** Gekozen adresboekregel waarvan het kaartpunt nog niet gevonden was. */
    picked: RememberLocationPayload | null
  ): Promise<{
    mapLabel: string;
    coords: { lat: number; lng: number };
    remember: RememberLocationPayload;
  } | null> => {
    const trimmed = rawText.trim();
    if (!trimmed) return null;

    if (mapboxToken) {
      try {
        const place = await geocodeAddress(picked ?? trimmed, mapboxToken);
        if (place) {
          return {
            mapLabel: place.mapLabel,
            coords: { lat: place.lat, lng: place.lng },
            remember: picked ?? {
              address: place.address,
              ...(place.postal_code ? { postal_code: place.postal_code } : {}),
              city: place.city,
              country_code: place.country_code,
            },
          };
        }
      } catch {
        // Fallback naar EUROPE_CITIES hieronder
      }
    }

    // Alleen een exacte plaatsnaam: "ven" mag geen Eindhoven worden.
    const q = (picked?.city ?? trimmed).toLowerCase();
    const cityMatch = EUROPE_CITIES.find(
      (c) =>
        c.label.toLowerCase() === q ||
        (c.city.toLowerCase() === q &&
          (!picked || c.country === picked.country_code))
    );
    if (cityMatch) {
      return {
        mapLabel: `${cityMatch.city}, ${cityMatch.country}`,
        coords: { lat: cityMatch.lat, lng: cityMatch.lng },
        remember: picked ?? {
          address: "",
          city: cityMatch.city,
          country_code: cityMatch.country,
        },
      };
    }

    return null;
  };

  const rememberInBackground = (item: RememberLocationPayload | null) => {
    if (!item || !supabaseReady || isDemoMode) return;
    fetch("/api/locations/remember", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
      keepalive: true,
    }).catch(() => {
      // Op de achtergrond; fout niet tonen
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (supabaseReady && !isDemoMode && userIsVerified !== true) {
      setFeedback({
        type: "error",
        text: "Uw account moet eerst door EuroDeck zijn goedgekeurd voordat u op de kaart kunt verschijnen.",
      });
      return;
    }

    const datesCheck = tripDatesSchema.safeParse({
      departure_date: departureDate || undefined,
      arrival_date: arrivalDate || undefined,
    });
    if (!datesCheck.success) {
      setFeedback({
        type: "error",
        text:
          datesCheck.error.issues[0]?.message ??
          "Controleer de vertrek- en aankomstdatum.",
      });
      return;
    }

    if (!currentInputText.trim() && !currentMapLabel.trim()) {
      setFeedback({
        type: "error",
        text: "Kies of typ eerst een vertrekpunt.",
      });
      return;
    }

    setSaving(true);
    try {
      let resolvedCurrentLabel = currentMapLabel.trim();
      let resolvedCurrentCoords = currentCoords;
      let resolvedCurrentRemember = currentRemember;

      if (!resolvedCurrentCoords || !resolvedCurrentLabel) {
        const found = await resolveTypedPlace(
          currentInputText,
          currentRemember
        );
        if (!found) {
          setFeedback({
            type: "error",
            text: "Dit adres is niet gevonden. Controleer de schrijfwijze.",
          });
          return;
        }
        resolvedCurrentLabel = found.mapLabel;
        resolvedCurrentCoords = found.coords;
        resolvedCurrentRemember = found.remember;
        setCurrentMapLabel(found.mapLabel);
        setCurrentCoords(found.coords);
        setCurrentRemember(found.remember);
      }

      let resolvedDestLabel: string | null = null;
      let resolvedDestCoords: { lat: number; lng: number } | null = null;
      let resolvedDestRemember: RememberLocationPayload | null = null;

      if (destinationInputText.trim()) {
        if (destinationCoords && destinationMapLabel.trim()) {
          resolvedDestLabel = destinationMapLabel.trim();
          resolvedDestCoords = destinationCoords;
          resolvedDestRemember = destinationRemember;
        } else {
          const foundDest = await resolveTypedPlace(
            destinationInputText,
            destinationRemember
          );
          if (!foundDest) {
            setFeedback({
              type: "error",
              text: "Dit adres is niet gevonden. Controleer de schrijfwijze.",
            });
            return;
          }
          resolvedDestLabel = foundDest.mapLabel;
          resolvedDestCoords = foundDest.coords;
          resolvedDestRemember = foundDest.remember;
          setDestinationMapLabel(foundDest.mapLabel);
          setDestinationCoords(foundDest.coords);
          setDestinationRemember(foundDest.remember);
        }
      }

      // Privacy: rond het kaartpunt af op ~1 km en schrijf alleen "Plaats, CC" naar driver_availability
      const roundedCurrent = roundForMap(resolvedCurrentCoords);
      const roundedDest = resolvedDestCoords
        ? roundForMap(resolvedDestCoords)
        : null;

      const nextExpires = availabilityExpiresAt({
        hours: durationHours,
        departure_date: departureDate || null,
        arrival_date: arrivalDate || null,
      });

      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        setFeedback({
          type: "success",
          text: isActive
            ? `Bijgewerkt op kaart: ${resolvedCurrentLabel} (${freeSpots} vrij, zichtbaar tot en met ${formatVisibleUntilNl(nextExpires)}).`
            : "Beschikbaarheid op pauze gezet.",
        });
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Log eerst in als transporteur.");

      const payload = {
        driver_id: user.id,
        is_demo: false,
        current_label: resolvedCurrentLabel,
        current_location: toEwktPoint(roundedCurrent.lat, roundedCurrent.lng),
        destination_label: resolvedDestLabel,
        destination_location: roundedDest
          ? toEwktPoint(roundedDest.lat, roundedDest.lng)
          : null,
        departure_date: departureDate || null,
        arrival_date: arrivalDate || null,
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

      // Onthoud gebruikte adressen op de achtergrond (niet voor GPS of openbare catalogus)
      rememberInBackground(resolvedCurrentRemember);
      rememberInBackground(resolvedDestRemember);

      setFeedback({
        type: "success",
        text: isActive
          ? `Live bijgewerkt op kaart (zichtbaar tot en met ${formatVisibleUntilNl(nextExpires)}).`
          : "Pin verborgen van de kaart.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Bijwerken mislukt.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptFixed = async (shipment: OpenRouteShipment) => {
    setFeedback(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase || shipmentsAreDemo) {
      setAcceptedIds((prev) => [...prev, shipment.id]);
      setFeedback({
        type: "success",
        text: `Rit ${shipment.reference_code} geaccepteerd (demo-modus).`,
      });
      return;
    }

    try {
      const { error } = await supabase.rpc("accept_fixed_shipment", {
        p_shipment_id: shipment.id,
      });
      if (error) throw error;
      notifyShipmentEvent(shipment.id, { event: "matched" });
      setAcceptedIds((prev) => [...prev, shipment.id]);
      setFeedback({
        type: "success",
        text: `Rit ${shipment.reference_code} gematcht.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err
          ? String((err as { message?: unknown }).message ?? "")
          : "";
      setFeedback({
        type: "error",
        text: /verified|policy/i.test(msg)
          ? "Uw transporteursaccount is nog niet geverifieerd. Alleen geverifieerde transporteurs kunnen direct accepteren."
          : msg || "Kon rit niet accepteren.",
      });
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-5 md:py-8 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Chauffeur-app
          </h1>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Beheer uw vrije laadplekken en bekijk open ritten.
          </p>
        </div>
        <Link
          href="/map"
          className="inline-flex min-h-[40px] items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
        >
          Kaart
        </Link>
      </div>

      {/* PWA Add-to-Home-Screen hint (Android prompt / iOS Safari tip) */}
      <PwaInstallBanner />

      {supabaseReady && !isDemoMode && userIsVerified === false && (
        <VerificationBanner
          role="transporter"
          pendingDetail="Daarna kunt u zich op de kaart zetten en open ritten bekijken."
        />
      )}

      {/* Tabs (>=48px) */}
      <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        <button
          type="button"
          onClick={() => setActiveTab("availability")}
          className={`min-h-[48px] rounded-[6px] text-[13px] font-medium transition-colors ${
            activeTab === "availability"
              ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
              : "text-[var(--text-secondary)]"
          }`}
        >
          Beschikbaarheid
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("open_shipments")}
          className={`min-h-[48px] rounded-[6px] text-[13px] font-medium transition-colors ${
            activeTab === "open_shipments"
              ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
              : "text-[var(--text-secondary)]"
          }`}
        >
          Open ritten
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-[8px] border px-3.5 py-3 text-[13px] ${
            feedback.type === "success"
              ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
              : "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === "availability" ? (
        <form onSubmit={handleSave} className="space-y-3.5">
          {/* Status Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            disabled={supabaseReady && !isDemoMode && userIsVerified !== true}
            onClick={() => setIsActive((v) => !v)}
            className="flex min-h-[72px] w-full items-center justify-between gap-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 text-left disabled:cursor-not-allowed disabled:opacity-50"
          >
            <div>
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)]">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isActive
                      ? "bg-[var(--status-available)]"
                      : "bg-[var(--text-secondary)]"
                  }`}
                />
                Beschikbaar op kaart
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                {isActive
                  ? `Zichtbaar voor autobedrijven${previewExpiresAt ? ` tot en met ${formatVisibleUntilNl(previewExpiresAt)}` : ""}`
                  : "Momenteel niet zichtbaar op de kaart"}
              </div>
            </div>

            <div
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                isActive
                  ? "bg-[var(--status-available)]"
                  : "bg-[var(--border-subtle)]"
              }`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-transform ${
                  isActive ? "translate-x-5.5" : "translate-x-0.5"
                }`}
              />
            </div>
          </button>

          {/* GPS & Route */}
          <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">
                Locatie &amp; route (van → naar)
              </h2>
              {distanceKm != null && (
                <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                  ~{distanceKm} km
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleUseGps}
              disabled={gpsLoading}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] disabled:opacity-50"
            >
              <Crosshair className="h-4 w-4 text-[var(--accent-primary)]" />
              {gpsLoading ? "GPS bepalen..." : "Huidige GPS-locatie"}
            </button>

            {gpsNote && (
              <p className="text-[12px] text-[var(--text-secondary)]">
                {gpsNote}
              </p>
            )}

            <div className="space-y-3">
              <DriverPlaceInput
                id="driver-origin"
                label="Vertrekpunt (van)"
                placeholder="Typ plaats, straat of kies uit adresboek..."
                text={currentInputText}
                mapboxToken={mapboxToken}
                supabaseReady={supabaseReady && !isDemoMode}
                actionSlot={
                  <Link
                    href="/profile#adresboek"
                    className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    Adresboek beheren
                  </Link>
                }
                onTextChange={handleCurrentPlaceTextChange}
                onSelect={handleSelectCurrentPlace}
              />

              <DriverPlaceInput
                id="driver-destination"
                label="Bestemming (naar, optioneel)"
                placeholder="Flexibel / typ bestemming of kies uit adresboek..."
                text={destinationInputText}
                mapboxToken={mapboxToken}
                supabaseReady={supabaseReady && !isDemoMode}
                onTextChange={handleDestinationPlaceTextChange}
                onSelect={handleSelectDestinationPlace}
              />

              {currentMapLabel && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Op de kaart zichtbaar als:{" "}
                  <strong className="font-medium text-[var(--text-primary)]">
                    {currentMapLabel}
                    {destinationMapLabel ? ` → ${destinationMapLabel}` : ""}
                  </strong>{" "}
                  (straat en bedrijfsnaam blijven privé).
                </p>
              )}

              {/* Optionele vertrek- en aankomstdatum (0013) */}
              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="driver-departure-date"
                    className="mb-1 flex items-center gap-1 text-[12px] text-[var(--text-secondary)]"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Vertrekdatum (optioneel)
                  </label>
                  <input
                    id="driver-departure-date"
                    type="date"
                    value={departureDate}
                    onChange={(e) => setDepartureDate(e.target.value)}
                    className="h-12 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="driver-arrival-date"
                    className="mb-1 flex items-center gap-1 text-[12px] text-[var(--text-secondary)]"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Aankomstdatum (optioneel)
                  </label>
                  <input
                    id="driver-arrival-date"
                    type="date"
                    min={departureDate || undefined}
                    value={arrivalDate}
                    onChange={(e) => setArrivalDate(e.target.value)}
                    className="h-12 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Capacity & Vehicle */}
          <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
            {/* Stepper 1-12 */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Vrije plekken
                </div>
                <div className="text-[12px] text-[var(--text-secondary)]">
                  Aantal beschikbare laadplaatsen (1–12)
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setFreeSpots((n) => Math.max(1, n - 1))}
                  aria-label="Minder plekken"
                  className="flex h-12 w-12 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center text-[18px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {freeSpots}
                </span>
                <button
                  type="button"
                  onClick={() => setFreeSpots((n) => Math.min(12, n + 1))}
                  aria-label="Meer plekken"
                  className="flex h-12 w-12 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Max Weight */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="text-[var(--text-secondary)]">
                  Max. gewicht per plek (kg)
                </span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {String(maxWeightKg).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} kg
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {WEIGHT_PRESETS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setMaxWeightKg(w)}
                    className={`min-h-[48px] rounded-[8px] border text-[12px] font-medium tabular-nums ${
                      maxWeightKg === w
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {String(w).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}
                  </button>
                ))}
              </div>
            </div>

            {/* Trailer Type */}
            <div>
              <label className="mb-1.5 block text-[12px] text-[var(--text-secondary)]">
                Type transporter
              </label>
              <select
                value={trailerType}
                onChange={(e) => setTrailerType(e.target.value as TrailerType)}
                className="h-12 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {(Object.keys(TRAILER_TYPE_LABELS) as TrailerType[]).map((t) => (
                  <option key={t} value={t}>
                    {TRAILER_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            {/* Winch Toggle */}
            <button
              type="button"
              onClick={() => setHasWinch((v) => !v)}
              className="flex min-h-[48px] w-full items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-[13px]"
            >
              <span className="font-medium text-[var(--text-primary)]">
                Lier aanwezig
              </span>
              <span
                className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold ${
                  hasWinch
                    ? "bg-[var(--status-available)]/15 text-[var(--status-available)]"
                    : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                }`}
              >
                {hasWinch ? "Ja" : "Nee"}
              </span>
            </button>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Kenteken oprijwagen
                </label>
                <input
                  type="text"
                  value={truckPlate}
                  onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
                  placeholder="V-123-AB"
                  className="h-12 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold tabular-nums uppercase text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Opmerking (optioneel)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Bijv. lage sportwagen mogelijk"
                  className="h-12 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            {/* Expiry 12u / 24u / 48u */}
            <div>
              <label className="mb-1.5 block text-[12px] text-[var(--text-secondary)]">
                Geldigheidsduur op kaart
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([12, 24, 48] as DurationHours[]).map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setDurationHours(hrs)}
                    className={`min-h-[48px] rounded-[8px] border text-[13px] font-semibold tabular-nums ${
                      durationHours === hrs
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {hrs}u
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                {previewExpiresAt &&
                  `Zichtbaar tot en met ${formatVisibleUntilNl(previewExpiresAt)}`}
              </p>
            </div>
          </section>

          <div className="space-y-1.5">
            {supabaseReady && !isDemoMode && userIsVerified === false ? (
              <p className="text-center text-[12px] text-[var(--text-secondary)]">
                Beschikbaar zodra uw account door EuroDeck is goedgekeurd.
              </p>
            ) : !canSaveAvailability ? (
              <p className="text-center text-[12px] text-[var(--text-secondary)]">
                Kies of typ eerst een vertrekpunt (GPS, adres of plaats) om op te
                slaan.
              </p>
            ) : null}
            <button
              type="submit"
              disabled={
                saving ||
                !canSaveAvailability ||
                (supabaseReady && !isDemoMode && userIsVerified !== true)
              }
              className="flex min-h-[50px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Bijwerken..." : "Bijwerken op kaart"}
            </button>
          </div>
        </form>
      ) : (
        <section className="space-y-3">
          {loadingShipments ? (
            [1, 2].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              />
            ))
          ) : routeShipments.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                {!isDemoMode && !userIsVerified
                  ? "Uw account wordt gecontroleerd"
                  : "Geen open ritten op deze route"}
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                {!isDemoMode && !userIsVerified
                  ? "Uw account wordt gecontroleerd. Daarna ziet u open ritten."
                  : "Pas uw vertrekpunt of bestemming aan of bekijk alle ritten."}
              </p>
            </div>
          ) : (
            routeShipments.map((s) => {
              const accepted = acceptedIds.includes(s.id);
              return (
                <article
                  key={s.id}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] tabular-nums text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {s.reference_code}
                        </span>
                        {s.distance_m != null && (
                          <>
                            <span>·</span>
                            <span>{(s.distance_m / 1000).toFixed(1)} km</span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 text-[15px] font-semibold text-[var(--text-primary)]">
                        {s.make} {s.model}
                      </h2>
                    </div>

                    <div className="text-right">
                      <div className="text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                        {s.target_price_eur != null
                          ? `€${s.target_price_eur}`
                          : "Op bod"}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {s.pricing_mode === "fixed" ? "Vaste prijs" : "Bieden"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)]">
                    <span>
                      {s.pickup_city}, {s.pickup_country}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                    <span>
                      {s.dropoff_city}, {s.dropoff_country}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    {s.weight_kg && (
                      <span className="tabular-nums">{s.weight_kg} kg</span>
                    )}
                    <span>·</span>
                    <span>{s.is_running ? "Rijdend" : "Niet-rijdend"}</span>
                    {s.requires_winch && (
                      <>
                        <span>·</span>
                        <span className="text-[var(--status-warning)] font-medium">
                          Lier verplicht
                        </span>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href={`/shipments/${encodeURIComponent(s.id)}`}
                      className="flex min-h-[48px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[13px] font-medium text-[var(--text-primary)]"
                    >
                      Bekijk dossier
                    </Link>

                    {s.pricing_mode === "fixed" ? (
                      <button
                        type="button"
                        disabled={accepted}
                        onClick={() => handleAcceptFixed(s)}
                        className={`flex min-h-[48px] items-center justify-center rounded-[8px] text-[13px] font-semibold ${
                          accepted
                            ? "border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
                            : "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)]"
                        }`}
                      >
                        {accepted ? "Geaccepteerd" : "Accepteren"}
                      </button>
                    ) : (
                      <Link
                        href={`/shipments/${encodeURIComponent(s.id)}`}
                        className="flex min-h-[48px] items-center justify-center rounded-[8px] bg-[var(--accent-primary)] text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                      >
                        Bod plaatsen
                      </Link>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}

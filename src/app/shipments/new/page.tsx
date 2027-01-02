"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Search } from "lucide-react";
import { VerificationBanner } from "@/components/auth/VerificationBanner";
import { DEMO_SHIPMENTS } from "@/components/lib/demo-data";
import { EUROPE_CITIES } from "@/components/lib/europe-cities";
import {
  getMapboxToken,
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { PricingMode, ShipmentRow } from "@/components/lib/types";
import {
  AddressAutocomplete,
  type AddressValue,
} from "@/components/shipments/AddressAutocomplete";
import { VehicleCatalogFields } from "@/components/shipments/VehicleCatalogFields";
import {
  normalizePlate,
  shipmentCreateSchema,
  toEwktPoint,
} from "@/lib/validation";
import type { CatalogVersion } from "@/lib/vehicles/catalog";
import type { LocationSearchResult } from "@/types/database";

const VEHICLE_COUNTRIES = [
  { code: "NL", label: "Nederland (NL)" },
  { code: "DE", label: "Duitsland (DE)" },
  { code: "BE", label: "België (BE)" },
  { code: "FR", label: "Frankrijk (FR)" },
  { code: "PL", label: "Polen (PL)" },
  { code: "IT", label: "Italië (IT)" },
  { code: "LU", label: "Luxemburg (LU)" },
  { code: "AT", label: "Oostenrijk (AT)" },
  { code: "CH", label: "Zwitserland (CH)" },
];

interface RdwApiResponse {
  found: boolean;
  plate?: string;
  make?: string | null;
  model?: string | null;
  kerb_weight_kg?: number | null;
  mass_ready_kg?: number | null;
  length_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  color?: string | null;
  vehicle_type?: string | null;
  body_type?: string | null;
  fuel_type?: string | null;
  first_registration?: string | null;
}

function resolveInitialCity(label: string): {
  city: string;
  country: string;
  lat: number | null;
  lng: number | null;
} {
  if (!label) {
    return { city: "", country: "NL", lat: null, lng: null };
  }
  const cityName = label.split(",")[0].trim().toLowerCase();
  const match = EUROPE_CITIES.find((c) => c.city.toLowerCase() === cityName);
  if (match) {
    return {
      city: match.city,
      country: match.country,
      lat: match.lat,
      lng: match.lng,
    };
  }
  return {
    city: label.split(",")[0].trim(),
    country: "NL",
    lat: null,
    lng: null,
  };
}

async function resolveCoordsForAddress(
  addr: AddressValue
): Promise<{ lat: number; lng: number } | null> {
  if (addr.lat != null && addr.lng != null) {
    return { lat: addr.lat, lng: addr.lng };
  }
  const cityLower = addr.city.trim().toLowerCase();
  if (cityLower) {
    const preset = EUROPE_CITIES.find(
      (c) => c.city.toLowerCase() === cityLower
    );
    if (preset) return { lat: preset.lat, lng: preset.lng };
  }
  const token = getMapboxToken();
  const q = [addr.address, addr.postal_code, addr.city, addr.country]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");
  if (token && q.length >= 3) {
    try {
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
          q
        )}.json?limit=1&access_token=${encodeURIComponent(token)}`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          features?: Array<{ center: [number, number] }>;
        };
        const center = data.features?.[0]?.center;
        if (center) return { lat: center[1], lng: center[0] };
      }
    } catch {
      // ignore geocoding network errors
    }
  }
  return null;
}

function NewShipmentFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preFrom = searchParams.get("from") ?? "";
  const preTo = searchParams.get("to") ?? "";

  const initialPickupCity = resolveInitialCity(preFrom);
  const initialDropoffCity = resolveInitialCity(preTo);

  const [vehicleCountry, setVehicleCountry] = useState("NL");
  const [licensePlate, setLicensePlate] = useState("");
  const [vin, setVin] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [color, setColor] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [lengthMm, setLengthMm] = useState("");
  const [widthMm, setWidthMm] = useState("");
  const [heightMm, setHeightMm] = useState("");
  const [pickupReference, setPickupReference] = useState("");
  const [selectedPickupLocation, setSelectedPickupLocation] =
    useState<LocationSearchResult | null>(null);

  const [isRunning, setIsRunning] = useState(true);
  const [requiresWinch, setRequiresWinch] = useState(false);
  const [rdwVerified, setRdwVerified] = useState(false);
  const [rdwLoading, setRdwLoading] = useState(false);
  const [rdwNotice, setRdwNotice] = useState<{
    type: "found" | "fallback";
    text: string;
  } | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    null
  );
  const [catalogApplied, setCatalogApplied] = useState(false);
  const appliedVersionRef = useRef<CatalogVersion | null>(null);
  const plateAbortRef = useRef<AbortController | null>(null);
  const lastAutoPlateRef = useRef<string>("");

  const [pickup, setPickup] = useState<AddressValue>({
    location_id: null,
    company: "",
    address: "",
    city: initialPickupCity.city,
    postal_code: "",
    country: initialPickupCity.country,
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    lat: initialPickupCity.lat,
    lng: initialPickupCity.lng,
  });

  const [dropoff, setDropoff] = useState<AddressValue>({
    company: "",
    address: "",
    city: initialDropoffCity.city,
    postal_code: "",
    country: initialDropoffCity.country,
    contact_name: "",
    contact_phone: "",
    lat: initialDropoffCity.lat,
    lng: initialDropoffCity.lng,
  });

  const [pickupWindowStart, setPickupWindowStart] = useState("");
  const [pickupWindowEnd, setPickupWindowEnd] = useState("");
  const [dropoffWindowEnd, setDropoffWindowEnd] = useState("");

  const [pricingMode, setPricingMode] = useState<PricingMode>("fixed");
  const [targetPriceEur, setTargetPriceEur] = useState("");
  const [senderInstructions, setSenderInstructions] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const supabaseReady = isSupabaseConfigured();
  const [isVerified, setIsVerified] = useState<boolean | null>(() =>
    supabaseReady ? null : true
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (!cancelled) setIsVerified(false);
        return;
      }
      const { data: prof } = await supabase
        .from("profiles")
        .select("is_verified")
        .eq("id", user.id)
        .maybeSingle();
      if (!cancelled) {
        setIsVerified(Boolean(prof?.is_verified));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Een lopende kentekencheck hoort bij het vorige kenteken of land. */
  const cancelPlateLookup = () => {
    plateAbortRef.current?.abort();
    lastAutoPlateRef.current = "";
    setRdwLoading(false);
    setRdwVerified(false);
  };

  const handleCountryChange = (cc: string) => {
    setVehicleCountry(cc);
    cancelPlateLookup();
    if (cc !== "NL") {
      setRdwNotice({
        type: "fallback",
        text: `Import (${cc}): kies hieronder merk, model en uitvoering om gewicht en maten in te vullen.`,
      });
    } else {
      setRdwNotice(null);
    }
  };

  /** Uitvoering loslaten en de waarden wissen die daarvan kwamen en niet zijn aangepast. */
  const clearCatalogVersion = useCallback(() => {
    const applied = appliedVersionRef.current;
    appliedVersionRef.current = null;
    setSelectedVersionId(null);
    setCatalogApplied(false);
    if (!applied) return;
    const clearIfSame = (value: number | null) => (prev: string) =>
      value != null && prev === String(value) ? "" : prev;
    setWeightKg(clearIfSame(applied.weight_kg));
    setLengthMm(clearIfSame(applied.length_mm));
    setWidthMm(clearIfSame(applied.width_mm));
    setHeightMm(clearIfSame(applied.height_mm));
  }, []);

  const runPlateLookup = useCallback(
    async (cleaned: string, country: string) => {
      plateAbortRef.current?.abort();
      const controller = new AbortController();
      plateAbortRef.current = controller;

      setRdwLoading(true);
      setRdwNotice(null);
      setRdwVerified(false);

      try {
        const res = await fetch(
          `/api/rdw?plate=${encodeURIComponent(cleaned)}&country=${encodeURIComponent(
            country
          )}`,
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;

        if (!res.ok) {
          setRdwNotice({
            type: "fallback",
            text:
              res.status === 401
                ? "Kentekencheck vereist een ingelogde sessie. Kies hieronder merk, model en uitvoering."
                : "Kentekencheck gaf geen resultaat. Kies hieronder merk, model en uitvoering.",
          });
          return;
        }

        const data = (await res.json()) as RdwApiResponse;
        if (controller.signal.aborted) return;

        if (data.found) {
          if (data.make) setMake(data.make);
          if (data.model) setModel(data.model);
          clearCatalogVersion();
          const resolvedWeight = data.mass_ready_kg ?? data.kerb_weight_kg;
          if (resolvedWeight) setWeightKg(String(resolvedWeight));
          if (data.length_mm) setLengthMm(String(data.length_mm));
          if (data.width_mm) setWidthMm(String(data.width_mm));
          if (data.height_mm) setHeightMm(String(data.height_mm));
          if (data.color) setColor(data.color);
          setRdwVerified(true);

          const details = [
            data.vehicle_type,
            data.body_type,
            data.fuel_type,
            data.kerb_weight_kg ? `ledig ${data.kerb_weight_kg} kg` : null,
            data.mass_ready_kg ? `rijklaar ${data.mass_ready_kg} kg` : null,
          ]
            .filter(Boolean)
            .join(" · ");

          setRdwNotice({
            type: "found",
            text: `Kenteken gevonden: ${data.make ?? ""} ${data.model ?? ""}${
              details ? ` (${details})` : ""
            }`.trim(),
          });
        } else {
          setRdwNotice({
            type: "fallback",
            text: `Kenteken ${cleaned} niet gevonden. Kies hieronder merk, model en uitvoering.`,
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (controller.signal.aborted) return;
        setRdwNotice({
          type: "fallback",
          text: "Kentekencheck niet bereikbaar. Kies hieronder merk, model en uitvoering.",
        });
      } finally {
        if (!controller.signal.aborted) {
          setRdwLoading(false);
        }
      }
    },
    [clearCatalogVersion]
  );

  // NL-kenteken automatisch opzoeken zodra er 6 tekens staan (400 ms debounce, oude aanvraag afbreken)
  useEffect(() => {
    if (vehicleCountry !== "NL") return;
    const cleaned = normalizePlate(licensePlate);
    if (cleaned.length !== 6) {
      if (cleaned.length < 6) lastAutoPlateRef.current = "";
      return;
    }
    if (cleaned === lastAutoPlateRef.current) return;

    const timer = setTimeout(() => {
      lastAutoPlateRef.current = cleaned;
      void runPlateLookup(cleaned, "NL");
    }, 400);

    return () => clearTimeout(timer);
  }, [licensePlate, vehicleCountry, runPlateLookup]);

  useEffect(() => () => plateAbortRef.current?.abort(), []);

  const handleRdwLookup = async () => {
    const cleaned = normalizePlate(licensePlate);
    if (!cleaned) {
      setRdwNotice({
        type: "fallback",
        text: "Vul eerst een Nederlands kenteken in.",
      });
      return;
    }
    lastAutoPlateRef.current = cleaned;
    await runPlateLookup(cleaned, vehicleCountry);
  };

  const handleCatalogMakeChange = (nextMake: string) => {
    setMake(nextMake);
    if (nextMake !== make) {
      setModel("");
      clearCatalogVersion();
    }
  };

  const handleCatalogModelChange = (nextModel: string) => {
    setModel(nextModel);
    if (nextModel !== model) clearCatalogVersion();
  };

  const handleCatalogVersionSelect = (version: CatalogVersion | null) => {
    if (!version) {
      clearCatalogVersion();
      return;
    }
    appliedVersionRef.current = version;
    setSelectedVersionId(version.id);
    setCatalogApplied(true);
    // rdw_verified blijft false bij invullen via de modellenlijst
    setRdwVerified(false);
    setWeightKg(version.weight_kg != null ? String(version.weight_kg) : "");
    setLengthMm(version.length_mm != null ? String(version.length_mm) : "");
    setWidthMm(version.width_mm != null ? String(version.width_mm) : "");
    setHeightMm(version.height_mm != null ? String(version.height_mm) : "");
  };

  const toIsoOrUndefined = (localDt: string): string | undefined => {
    if (!localDt) return undefined;
    const d = new Date(localDt);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (supabaseReady && isVerified !== true) {
      setErrorMsg(
        "Uw bedrijf moet eerst door EuroDeck zijn goedgekeurd voordat u een rit kunt plaatsen."
      );
      return;
    }
    setSubmitting(true);

    const [pickupCoords, dropoffCoords] = await Promise.all([
      resolveCoordsForAddress(pickup),
      resolveCoordsForAddress(dropoff),
    ]);

    if (!pickupCoords) {
      setSubmitting(false);
      setErrorMsg(
        "Kies een ophaallocatie via de zoekbalk of een bekende plaats zodat de coördinaten bekend zijn."
      );
      return;
    }
    if (!dropoffCoords) {
      setSubmitting(false);
      setErrorMsg(
        "Kies een afleverlocatie via de zoekbalk of een bekende plaats zodat de coördinaten bekend zijn."
      );
      return;
    }

    const parsed = shipmentCreateSchema.safeParse({
      vehicle_country: vehicleCountry,
      license_plate: licensePlate.trim() ? normalizePlate(licensePlate) : undefined,
      vin: vin.trim() ? vin.trim().toUpperCase() : undefined,
      make: make.trim(),
      model: model.trim(),
      color: color.trim() || undefined,
      weight_kg: weightKg.trim() ? Number(weightKg) : undefined,
      length_mm: lengthMm.trim() ? Number(lengthMm) : undefined,
      width_mm: widthMm.trim() ? Number(widthMm) : undefined,
      height_mm: heightMm.trim() ? Number(heightMm) : undefined,
      pickup_reference: pickupReference.trim() || undefined,
      is_running: isRunning,
      requires_winch: requiresWinch,
      rdw_verified: vehicleCountry === "NL" ? rdwVerified : false,
      pickup: {
        company: pickup.company.trim() || undefined,
        address: pickup.address.trim(),
        city: pickup.city.trim(),
        postal_code: pickup.postal_code.trim() || undefined,
        country: pickup.country,
        contact_name: pickup.contact_name.trim() || undefined,
        contact_phone: pickup.contact_phone.trim() || undefined,
        contact_email: pickup.contact_email?.trim() || undefined,
        lat: pickupCoords.lat,
        lng: pickupCoords.lng,
      },
      pickup_window_start: toIsoOrUndefined(pickupWindowStart),
      pickup_window_end: toIsoOrUndefined(pickupWindowEnd),
      dropoff: {
        company: dropoff.company.trim() || undefined,
        address: dropoff.address.trim(),
        city: dropoff.city.trim(),
        postal_code: dropoff.postal_code.trim() || undefined,
        country: dropoff.country,
        contact_name: dropoff.contact_name.trim() || undefined,
        contact_phone: dropoff.contact_phone.trim() || undefined,
        lat: dropoffCoords.lat,
        lng: dropoffCoords.lng,
      },
      dropoff_window_end: toIsoOrUndefined(dropoffWindowEnd),
      pricing_mode: pricingMode,
      target_price_eur: targetPriceEur.trim()
        ? Number(targetPriceEur)
        : undefined,
      sender_instructions: senderInstructions.trim() || undefined,
    });

    if (!parsed.success) {
      setSubmitting(false);
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Controleer de verplichte velden."
      );
      return;
    }

    const v = parsed.data;

    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.push("/login?next=/shipments/new");
          return;
        }

        const { data, error } = await supabase
          .from("shipments")
          .insert({
            dealer_id: user.id,
            status: "open",
            vehicle_country: v.vehicle_country,
            license_plate: v.license_plate ?? null,
            vin: v.vin ?? null,
            make: v.make,
            model: v.model,
            color: v.color ?? null,
            weight_kg: v.weight_kg ?? null,
            length_mm: v.length_mm ?? null,
            width_mm: v.width_mm ?? null,
            height_mm: v.height_mm ?? null,
            pickup_reference: v.pickup_reference ?? null,
            pickup_location_id: pickup.location_id ?? null,
            is_running: v.is_running,
            requires_winch: v.requires_winch,
            rdw_verified: v.rdw_verified,
            pickup_company: v.pickup.company ?? null,
            pickup_address: v.pickup.address,
            pickup_city: v.pickup.city,
            pickup_postal_code: v.pickup.postal_code ?? null,
            pickup_country: v.pickup.country,
            pickup_contact_name: v.pickup.contact_name ?? null,
            pickup_contact_phone: v.pickup.contact_phone ?? null,
            pickup_contact_email: v.pickup.contact_email ?? null,
            pickup_location: toEwktPoint(v.pickup.lat, v.pickup.lng),
            pickup_window_start: v.pickup_window_start ?? null,
            pickup_window_end: v.pickup_window_end ?? null,
            dropoff_company: v.dropoff.company ?? null,
            dropoff_address: v.dropoff.address,
            dropoff_city: v.dropoff.city,
            dropoff_postal_code: v.dropoff.postal_code ?? null,
            dropoff_country: v.dropoff.country,
            dropoff_contact_name: v.dropoff.contact_name ?? null,
            dropoff_contact_phone: v.dropoff.contact_phone ?? null,
            dropoff_location: toEwktPoint(v.dropoff.lat, v.dropoff.lng),
            dropoff_window_end: v.dropoff_window_end ?? null,
            pricing_mode: v.pricing_mode,
            target_price_eur: v.target_price_eur ?? null,
            sender_instructions: v.sender_instructions ?? null,
          })
          .select("id")
          .single();
        if (error) throw error;
        if (data?.id) {
          router.push(`/shipments/${data.id}`);
          return;
        }
        throw new Error("Rit is niet opgeslagen. Probeer het opnieuw.");
      }

      const demoId = `demo-ship-${Date.now()}`;
      const created: ShipmentRow = {
        id: demoId,
        reference_code: `ED-${Math.random()
          .toString(16)
          .slice(2, 10)
          .toUpperCase()}`,
        dealer_id: "demo-user-0000",
        transporter_id: null,
        status: "open",
        vehicle_country: v.vehicle_country,
        license_plate: v.license_plate ?? null,
        vin: v.vin ?? null,
        make: v.make,
        model: v.model,
        color: v.color ?? null,
        weight_kg: v.weight_kg ?? null,
        length_mm: v.length_mm ?? null,
        width_mm: v.width_mm ?? null,
        height_mm: v.height_mm ?? null,
        pickup_reference: v.pickup_reference ?? null,
        pickup_location_id: pickup.location_id ?? null,
        pickup_contact_email: v.pickup.contact_email ?? null,
        is_running: v.is_running,
        requires_winch: v.requires_winch,
        rdw_verified: v.rdw_verified,
        pickup_company: v.pickup.company ?? null,
        pickup_address: v.pickup.address,
        pickup_city: v.pickup.city,
        pickup_postal_code: v.pickup.postal_code ?? null,
        pickup_country: v.pickup.country,
        pickup_contact_name: v.pickup.contact_name ?? null,
        pickup_contact_phone: v.pickup.contact_phone ?? null,
        pickup_location: toEwktPoint(v.pickup.lat, v.pickup.lng),
        pickup_window_start: v.pickup_window_start ?? null,
        pickup_window_end: v.pickup_window_end ?? null,
        dropoff_company: v.dropoff.company ?? null,
        dropoff_address: v.dropoff.address,
        dropoff_city: v.dropoff.city,
        dropoff_postal_code: v.dropoff.postal_code ?? null,
        dropoff_country: v.dropoff.country,
        dropoff_contact_name: v.dropoff.contact_name ?? null,
        dropoff_contact_phone: v.dropoff.contact_phone ?? null,
        dropoff_location: toEwktPoint(v.dropoff.lat, v.dropoff.lng),
        dropoff_window_end: v.dropoff_window_end ?? null,
        pricing_mode: v.pricing_mode,
        target_price_eur: v.target_price_eur ?? null,
        agreed_price_eur: null,
        sender_instructions: v.sender_instructions ?? null,
        matched_at: null,
        loaded_at: null,
        delivered_at: null,
        cancelled_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (typeof window !== "undefined") {
        const raw = window.sessionStorage.getItem("eurodeck_demo_shipments");
        const existing: ShipmentRow[] = raw
          ? (JSON.parse(raw) as ShipmentRow[])
          : DEMO_SHIPMENTS;
        window.sessionStorage.setItem(
          "eurodeck_demo_shipments",
          JSON.stringify([created, ...existing])
        );
      }

      router.push(`/shipments/${demoId}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Kon rit niet aanmaken."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 lg:px-8 space-y-5">
      <div>
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Terug naar ritten
        </Link>
        <h1 className="mt-2 text-[18px] font-semibold text-[var(--text-primary)]">
          Nieuwe rit aanmaken
        </h1>
        <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
          Vul een Nederlands kenteken in of kies merk, model en uitvoering.
          Gewicht en maten vullen we dan in.
        </p>
      </div>

      {supabaseReady && isVerified === false && (
        <VerificationBanner
          role="dealer"
          pendingDetail="Daarna kunt u nieuwe ritten plaatsen."
        />
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Voertuig */}
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              1. Voertuig
            </h2>
            {rdwVerified && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--status-available)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-available)]" />
                Kenteken gecontroleerd
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Kentekenland
              </label>
              <select
                value={vehicleCountry}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {VEHICLE_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div
              className={
                vehicleCountry === "NL" ? "sm:col-span-4" : "sm:col-span-7"
              }
            >
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Kenteken
              </label>
              <input
                type="text"
                value={licensePlate}
                onChange={(e) => {
                  setLicensePlate(e.target.value.toUpperCase());
                  cancelPlateLookup();
                  if (vehicleCountry === "NL") setRdwNotice(null);
                }}
                placeholder={vehicleCountry === "NL" ? "P-482-KD" : "D-AB-1234"}
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold tabular-nums uppercase text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            {vehicleCountry === "NL" && (
              <div className="sm:col-span-3 flex items-end">
                <button
                  type="button"
                  onClick={handleRdwLookup}
                  disabled={rdwLoading}
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {rdwLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  Kentekencheck
                </button>
              </div>
            )}
          </div>

          {rdwNotice && (
            <div
              className={`rounded-[8px] border px-3 py-2 text-[12px] ${
                rdwNotice.type === "found"
                  ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
                  : "border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 text-[var(--status-warning)]"
              }`}
            >
              {rdwNotice.text}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-6">
            <VehicleCatalogFields
              make={make}
              model={model}
              selectedVersionId={selectedVersionId}
              onMakeChange={handleCatalogMakeChange}
              onModelChange={handleCatalogModelChange}
              onSelectVersion={handleCatalogVersionSelect}
            />

            <div className="sm:col-span-4">
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                VIN / Chassisnummer
              </label>
              <input
                type="text"
                maxLength={17}
                value={vin}
                onChange={(e) => setVin(e.target.value.toUpperCase())}
                placeholder="WBA51FZ090FM12847"
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums uppercase text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Kleur
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Zwart"
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            {/* Weight & Full Dimensions (0004) */}
            <div className="sm:col-span-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Gewicht (kg)
                </label>
                <input
                  type="number"
                  min={400}
                  max={15000}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="1850"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Lengte (mm)
                </label>
                <input
                  type="number"
                  min={1500}
                  max={12000}
                  value={lengthMm}
                  onChange={(e) => setLengthMm(e.target.value)}
                  placeholder="4710"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Breedte (mm)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={3000}
                  value={widthMm}
                  onChange={(e) => setWidthMm(e.target.value)}
                  placeholder="1830"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Hoogte (mm)
                </label>
                <input
                  type="number"
                  min={800}
                  max={4000}
                  value={heightMm}
                  onChange={(e) => setHeightMm(e.target.value)}
                  placeholder="1440"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              {catalogApplied && (
                <p className="col-span-2 sm:col-span-4 text-[11px] text-[var(--text-secondary)]">
                  Standaardwaarden voor deze uitvoering. Controleer ze en pas ze
                  zo nodig aan.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                const next = !isRunning;
                setIsRunning(next);
                if (!next) setRequiresWinch(true);
              }}
              className="flex h-10 items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[12px]"
            >
              <span className="font-medium text-[var(--text-primary)]">
                Rijdend
              </span>
              <span
                className={`font-semibold ${
                  isRunning
                    ? "text-[var(--status-available)]"
                    : "text-[var(--status-warning)]"
                }`}
              >
                {isRunning ? "Ja" : "Nee"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRequiresWinch((v) => !v)}
              className="flex h-10 items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[12px]"
            >
              <span className="font-medium text-[var(--text-primary)]">
                Lier verplicht
              </span>
              <span
                className={`font-semibold ${
                  requiresWinch
                    ? "text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {requiresWinch ? "Ja" : "Nee"}
              </span>
            </button>
          </div>
        </section>

        {/* 2. Ophaaladres (met Compounds & Eigen Locaties catalogus) */}
        <AddressAutocomplete
          title="2. Ophaaladres"
          value={pickup}
          onChange={setPickup}
          enableLocationsCatalog
          showContactEmail
          onLocationSelected={setSelectedPickupLocation}
        />

        {/* Vrijgave- / ophaalcode (0004) */}
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="pickup-reference"
              className="text-[13px] font-semibold text-[var(--text-primary)]"
            >
              Vrijgave- / ophaalcode (veiling of compound)
            </label>
            {selectedPickupLocation?.pickup_code_required && (
              <span className="text-[11px] font-medium text-[var(--status-warning)]">
                Vereist door {selectedPickupLocation.name}
              </span>
            )}
          </div>
          <input
            id="pickup-reference"
            type="text"
            maxLength={80}
            value={pickupReference}
            onChange={(e) => setPickupReference(e.target.value)}
            placeholder={
              selectedPickupLocation?.pickup_code_hint ||
              "Bijv. BCA-88421, AUTO1-code of terminalreferentie"
            }
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </section>

        {/* 3. Afleveradres */}
        <AddressAutocomplete
          title="3. Losadres"
          value={dropoff}
          onChange={setDropoff}
        />

        {/* 4. Tijdvak, Prijs & Opmerkingen */}
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h2 className="border-b border-[var(--border-subtle)] pb-2.5 text-[14px] font-semibold text-[var(--text-primary)]">
            4. Tijdvak &amp; prijs
          </h2>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Ophalen vanaf
              </label>
              <input
                type="datetime-local"
                value={pickupWindowStart}
                onChange={(e) => setPickupWindowStart(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Ophalen uiterlijk
              </label>
              <input
                type="datetime-local"
                value={pickupWindowEnd}
                onChange={(e) => setPickupWindowEnd(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Afleveren uiterlijk
              </label>
              <input
                type="datetime-local"
                value={dropoffWindowEnd}
                onChange={(e) => setDropoffWindowEnd(e.target.value)}
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPricingMode("fixed")}
              className={`rounded-[8px] border p-3 text-left ${
                pricingMode === "fixed"
                  ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              }`}
            >
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                Vaste prijs
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Direct accepteren door transporteur
              </div>
            </button>
            <button
              type="button"
              onClick={() => setPricingMode("bid")}
              className={`rounded-[8px] border p-3 text-left ${
                pricingMode === "bid"
                  ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              }`}
            >
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                Bieden
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                Ontvang prijsvoorstellen en kies zelf
              </div>
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                {pricingMode === "fixed"
                  ? "Vaste prijs (€ excl. BTW) *"
                  : "Richtprijs (€, optioneel)"}
              </label>
              <input
                type="number"
                min={0}
                step="5"
                required={pricingMode === "fixed"}
                value={targetPriceEur}
                onChange={(e) => setTargetPriceEur(e.target.value)}
                placeholder="295"
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Opmerkingen / instructies (CMR vak 13)
              </label>
              <input
                type="text"
                value={senderInstructions}
                onChange={(e) => setSenderInstructions(e.target.value)}
                placeholder="Sleutels bij receptie, lage voorlip..."
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {errorMsg && (
          <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3.5 py-2.5 text-[13px] text-[var(--status-danger)]">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Link
            href="/shipments"
            className="inline-flex h-10 items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Annuleren
          </Link>
          <button
            type="submit"
            disabled={submitting || (supabaseReady && isVerified !== true)}
            className="inline-flex h-10 items-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Aanmaken..." : "Rit plaatsen"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function NewShipmentPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-8 text-[13px] text-[var(--text-secondary)]">
          Formulier laden...
        </div>
      }
    >
      <NewShipmentFormContent />
    </Suspense>
  );
}

"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Anchor,
  ArrowLeft,
  BadgeCheck,
  CarFront,
  CheckCircle2,
  Euro,
  Loader2,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { DEMO_SHIPMENTS } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { PricingMode, ShipmentRow } from "@/components/lib/types";
import {
  AddressAutocomplete,
  type AddressValue,
} from "@/components/shipments/AddressAutocomplete";
import {
  normalizePlate,
  shipmentCreateSchema,
  toEwktPoint,
} from "@/lib/validation";

const VEHICLE_COUNTRIES = [
  { code: "NL", label: "Nederland (NL) — RDW auto-fill" },
  { code: "DE", label: "Duitsland (DE) — import" },
  { code: "BE", label: "België (BE) — import" },
  { code: "FR", label: "Frankrijk (FR) — import" },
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
  length_mm?: number | null;
  fuel_type?: string | null;
  first_registration?: string | null;
}

function NewShipmentFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabaseReady = isSupabaseConfigured();
  const prefilledTo = searchParams.get("to") ?? "";

  // Step 1: Vehicle
  const [vehicleCountry, setVehicleCountry] = useState("NL");
  const [licensePlate, setLicensePlate] = useState("");
  const [vin, setVin] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [color, setColor] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [lengthMm, setLengthMm] = useState("");
  const [isRunning, setIsRunning] = useState(true);
  const [requiresWinch, setRequiresWinch] = useState(false);
  const [rdwVerified, setRdwVerified] = useState(false);
  const [rdwLoading, setRdwLoading] = useState(false);
  const [rdwNotice, setRdwNotice] = useState<{
    type: "found" | "fallback";
    text: string;
  } | null>(null);

  // Step 2: Pickup & Dropoff
  const [pickup, setPickup] = useState<AddressValue>({
    company: "",
    address: "",
    city: "Düsseldorf",
    postal_code: "",
    country: "DE",
    contact_name: "",
    contact_phone: "",
    lat: 51.2277,
    lng: 6.7735,
  });

  const [dropoff, setDropoff] = useState<AddressValue>({
    company: "",
    address: "",
    city: prefilledTo ? prefilledTo.split(",")[0].trim() : "Eindhoven",
    postal_code: "",
    country: "NL",
    contact_name: "",
    contact_phone: "",
    lat: 51.4416,
    lng: 5.4697,
  });

  const [pickupWindowStart, setPickupWindowStart] = useState("");
  const [pickupWindowEnd, setPickupWindowEnd] = useState("");
  const [dropoffWindowEnd, setDropoffWindowEnd] = useState("");

  // Step 3: Pricing & Instructions
  const [pricingMode, setPricingMode] = useState<PricingMode>("fixed");
  const [targetPriceEur, setTargetPriceEur] = useState("295");
  const [senderInstructions, setSenderInstructions] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCountryChange = (cc: string) => {
    setVehicleCountry(cc);
    if (cc !== "NL") {
      setRdwVerified(false);
      setRdwNotice({
        type: "fallback",
        text: `Land is ${cc}: RDW werkt alleen voor NL-kentekens. Vul merk, model, VIN en gewicht handmatig in.`,
      });
    } else {
      setRdwNotice(null);
    }
  };

  const handleRdwLookup = async () => {
    const cleaned = normalizePlate(licensePlate);
    if (!cleaned) {
      setRdwNotice({
        type: "fallback",
        text: "Vul eerst een Nederlands kenteken in (bijv. P-482-KD).",
      });
      return;
    }

    setRdwLoading(true);
    setRdwNotice(null);
    setRdwVerified(false);

    try {
      const res = await fetch(
        `/api/rdw?plate=${encodeURIComponent(cleaned)}&country=${encodeURIComponent(
          vehicleCountry
        )}`
      );

      if (res.status === 401) {
        setRdwNotice({
          type: "fallback",
          text: "RDW-koppeling vereist een actieve inlogsessie. Vul de voertuiggegevens hieronder handmatig in (of log in via /login).",
        });
        return;
      }

      if (!res.ok) {
        setRdwNotice({
          type: "fallback",
          text: "RDW gaf geen resultaat terug. Schakel direct over op handmatige invoer.",
        });
        return;
      }

      const data = (await res.json()) as RdwApiResponse;
      if (data.found) {
        if (data.make) setMake(data.make);
        if (data.model) setModel(data.model);
        if (data.kerb_weight_kg) setWeightKg(String(data.kerb_weight_kg));
        if (data.length_mm) setLengthMm(String(data.length_mm));
        setRdwVerified(true);
        const extras = [data.fuel_type, data.first_registration]
          .filter(Boolean)
          .join(" · ");
        setRdwNotice({
          type: "found",
          text: `RDW gevonden (${data.plate ?? cleaned}): ${data.make ?? ""} ${
            data.model ?? ""
          }${extras ? ` (${extras})` : ""}.`,
        });
      } else {
        setRdwNotice({
          type: "fallback",
          text: `Kenteken "${cleaned}" niet gevonden bij RDW. Vul merk, model, VIN en gewicht handmatig in.`,
        });
      }
    } catch {
      setRdwNotice({
        type: "fallback",
        text: "Kon RDW niet bereiken. Vul voertuiggegevens direct handmatig in.",
      });
    } finally {
      setRdwLoading(false);
    }
  };

  const toIsoOrUndefined = (localDt: string): string | undefined => {
    if (!localDt) return undefined;
    const d = new Date(localDt);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const candidate = {
      vehicle_country: vehicleCountry,
      license_plate: licensePlate.trim() ? normalizePlate(licensePlate) : undefined,
      vin: vin.trim() ? vin.trim().toUpperCase() : undefined,
      make: make.trim(),
      model: model.trim(),
      color: color.trim() || undefined,
      weight_kg: weightKg.trim() ? Number(weightKg) : undefined,
      length_mm: lengthMm.trim() ? Number(lengthMm) : undefined,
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
        lat: pickup.lat,
        lng: pickup.lng,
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
        lat: dropoff.lat,
        lng: dropoff.lng,
      },
      dropoff_window_end: toIsoOrUndefined(dropoffWindowEnd),
      pricing_mode: pricingMode,
      target_price_eur: targetPriceEur.trim()
        ? Number(targetPriceEur)
        : undefined,
      sender_instructions: senderInstructions.trim() || undefined,
    };

    const parsed = shipmentCreateSchema.safeParse(candidate);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMsg(
        firstIssue?.message ?? "Controleer de verplichte velden in het formulier."
      );
      return;
    }

    const v = parsed.data;
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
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
              sender_instructions: v.sender_instructions ?? null,
            })
            .select("id")
            .single();

          if (error) throw error;
          if (data?.id) {
            router.push(`/shipments/${data.id}`);
            return;
          }
        }
      }

      // Demo preview mode persistence in sessionStorage
      const demoId = `demo-ship-${Date.now()}`;
      const newDemoShipment: ShipmentRow = {
        id: demoId,
        reference_code: `ED-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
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
        const existingRaw = window.sessionStorage.getItem(
          "eurodeck_demo_shipments"
        );
        const existing: ShipmentRow[] = existingRaw
          ? (JSON.parse(existingRaw) as ShipmentRow[])
          : DEMO_SHIPMENTS;
        window.sessionStorage.setItem(
          "eurodeck_demo_shipments",
          JSON.stringify([newDemoShipment, ...existing])
        );
      }

      router.push(`/shipments/${demoId}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Kon de rit niet opslaan. Controleer of je bent ingelogd als handelaar."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 lg:px-6 lg:py-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-sm text-[#94A3B8] hover:text-[#F8FAFC]"
        >
          <ArrowLeft className="h-4 w-4" />
          Terug naar ritten
        </Link>
        {!supabaseReady && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 text-[11px] font-medium text-[#F59E0B]">
            <Sparkles className="h-3 w-3" /> Demo-modus
          </span>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          Nieuwe transportopdracht (30-seconden formulier)
        </h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Vul een NL-kenteken in voor directe RDW auto-fill, of kies een
          buitenlands land (DE/BE/FR) voor directe import-invoer.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* SECTION 1: VEHICLE + RDW LOOKUP */}
        <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263554] pb-3">
            <div className="flex items-center gap-2">
              <CarFront className="h-5 w-5 text-[#F97316]" />
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                1. Voertuiggegevens
              </h2>
            </div>
            {rdwVerified && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 py-1 text-xs font-semibold text-[#10B981]">
                <BadgeCheck className="h-3.5 w-3.5" />
                RDW geverifieerd
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                Kentekenland
              </label>
              <select
                value={vehicleCountry}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              >
                {VEHICLE_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code} className="bg-[#111B2E]">
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={vehicleCountry === "NL" ? "sm:col-span-4" : "sm:col-span-7"}>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                Kenteken {vehicleCountry !== "NL" ? "(optioneel bij VIN)" : ""}
              </label>
              <input
                type="text"
                value={licensePlate}
                onChange={(e) => {
                  setLicensePlate(e.target.value.toUpperCase());
                  setRdwVerified(false);
                }}
                placeholder={vehicleCountry === "NL" ? "P-482-KD" : "D-AB-1234"}
                className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm font-bold tabular-nums uppercase tracking-wider text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            {vehicleCountry === "NL" && (
              <div className="sm:col-span-3 flex items-end">
                <button
                  type="button"
                  onClick={handleRdwLookup}
                  disabled={rdwLoading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-50"
                >
                  {rdwLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  RDW check
                </button>
              </div>
            )}
          </div>

          {rdwNotice && (
            <div
              className={`flex items-start gap-2 rounded-[10px] border px-3.5 py-2.5 text-xs ${
                rdwNotice.type === "found"
                  ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#A7F3D0]"
                  : "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FDE68A]"
              }`}
            >
              {rdwNotice.type === "found" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              )}
              <span>{rdwNotice.text}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-6">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Merk *
              </label>
              <input
                type="text"
                required
                value={make}
                onChange={(e) => setMake(e.target.value)}
                placeholder="BMW"
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Model *
              </label>
              <input
                type="text"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="330e Touring"
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs text-[#94A3B8]">
                VIN / Chassisnummer{" "}
                {vehicleCountry !== "NL" ? "(17 tekens aanbevolen)" : "(optioneel)"}
              </label>
              <input
                type="text"
                maxLength={17}
                value={vin}
                onChange={(e) => setVin(e.target.value.toUpperCase())}
                placeholder="WBA51FZ090FM12847"
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm tabular-nums uppercase text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Gewicht (kg)
              </label>
              <input
                type="number"
                min={400}
                max={15000}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="1850"
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Lengte (mm)
              </label>
              <input
                type="number"
                min={1500}
                max={12000}
                value={lengthMm}
                onChange={(e) => setLengthMm(e.target.value)}
                placeholder="4710"
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="mb-1 block text-xs text-[#94A3B8]">Kleur</label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Zwart"
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>
          </div>

          {/* Running & Winch toggles */}
          <div className="grid gap-3 sm:grid-cols-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const next = !isRunning;
                setIsRunning(next);
                if (!next) setRequiresWinch(true);
              }}
              className={`flex min-h-[52px] items-center justify-between rounded-[10px] border px-4 text-left transition-colors ${
                isRunning
                  ? "border-[#10B981]/50 bg-[#10B981]/10"
                  : "border-[#F59E0B]/50 bg-[#F59E0B]/10"
              }`}
            >
              <div>
                <div className="text-sm font-semibold text-[#F8FAFC]">
                  Voertuig is rijdend
                </div>
                <div className="text-[11px] text-[#94A3B8]">
                  Kan zelfstandig de oprijplaten oprijden
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  isRunning
                    ? "bg-[#10B981] text-[#0B1220]"
                    : "bg-[#F59E0B] text-[#0B1220]"
                }`}
              >
                {isRunning ? "JA" : "NEE"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRequiresWinch((v) => !v)}
              className={`flex min-h-[52px] items-center justify-between rounded-[10px] border px-4 text-left transition-colors ${
                requiresWinch
                  ? "border-[#F97316]/60 bg-[#F97316]/10"
                  : "border-[#263554] bg-[#0B1220]"
              }`}
            >
              <div className="flex items-center gap-2">
                <Anchor
                  className={`h-4 w-4 ${
                    requiresWinch ? "text-[#F97316]" : "text-[#94A3B8]"
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-[#F8FAFC]">
                    Lier verplicht
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">
                    Filtert op transporters met lier
                  </div>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  requiresWinch
                    ? "bg-[#F97316] text-white"
                    : "bg-[#1A2742] text-[#94A3B8]"
                }`}
              >
                {requiresWinch ? "JA" : "NEE"}
              </span>
            </button>
          </div>
        </section>

        {/* SECTION 2: PICKUP & DROPOFF ADDRESSES */}
        <div className="grid gap-6 lg:grid-cols-2">
          <AddressAutocomplete
            title="2. Ophaaladres (Afzender)"
            accentColor="emerald"
            value={pickup}
            onChange={setPickup}
          />
          <AddressAutocomplete
            title="3. Afleveradres (Ontvanger)"
            accentColor="orange"
            value={dropoff}
            onChange={setDropoff}
          />
        </div>

        {/* Time windows */}
        <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Tijdvakken (optioneel)
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Ophalen vanaf
              </label>
              <input
                type="datetime-local"
                value={pickupWindowStart}
                onChange={(e) => setPickupWindowStart(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-xs tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Ophalen uiterlijk
              </label>
              <input
                type="datetime-local"
                value={pickupWindowEnd}
                onChange={(e) => setPickupWindowEnd(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-xs tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Afleveren uiterlijk
              </label>
              <input
                type="datetime-local"
                value={dropoffWindowEnd}
                onChange={(e) => setDropoffWindowEnd(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-xs tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* SECTION 3: PRICING & INSTRUCTIONS */}
        <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#263554] pb-3">
            <Euro className="h-5 w-5 text-[#F97316]" />
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              4. Prijsmodus &amp; Instructies
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setPricingMode("fixed")}
              className={`rounded-[10px] border p-4 text-left transition-colors ${
                pricingMode === "fixed"
                  ? "border-[#F97316] bg-[#F97316]/10"
                  : "border-[#263554] bg-[#0B1220] hover:border-[#3A4F7A]"
              }`}
            >
              <div className="text-sm font-bold text-[#F8FAFC]">
                Vaste meeneemprijs
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Eerste geverifieerde transporteur die klikt accepteert de rit
                direct en atomisch.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPricingMode("bid")}
              className={`rounded-[10px] border p-4 text-left transition-colors ${
                pricingMode === "bid"
                  ? "border-[#F97316] bg-[#F97316]/10"
                  : "border-[#263554] bg-[#0B1220] hover:border-[#3A4F7A]"
              }`}
            >
              <div className="text-sm font-bold text-[#F8FAFC]">
                Bieden door transporteurs
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Ontvang prijsbiedingen en kies zelf welke transporteur de rit
                rijdt.
              </p>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                {pricingMode === "fixed"
                  ? "Vaste prijs (€ excl. BTW) *"
                  : "Richtprijs (€ excl. BTW, optioneel)"}
              </label>
              <div className="relative">
                <Euro className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="number"
                  min={0}
                  step="5"
                  required={pricingMode === "fixed"}
                  value={targetPriceEur}
                  onChange={(e) => setTargetPriceEur(e.target.value)}
                  placeholder="295"
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-10 pr-3.5 text-base font-bold tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Facturatie onderling — geen online betalingen in MVP v1.
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                Instructies afzender (CMR vak 13, optioneel)
              </label>
              <textarea
                rows={3}
                value={senderInstructions}
                onChange={(e) => setSenderInstructions(e.target.value)}
                placeholder="Bijv. sleutels bij receptie, COC-document meenemen, lage sportwagen..."
                className="w-full rounded-[10px] border border-[#263554] bg-[#1A2742] p-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-[10px] border border-[#EF4444]/40 bg-[#EF4444]/10 p-3.5 text-sm text-[#FCA5A5]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link
            href="/shipments"
            className="inline-flex min-h-[48px] items-center rounded-[10px] border border-[#263554] bg-[#111B2E] px-5 text-sm font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
          >
            Annuleren
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-7 text-sm font-bold text-white shadow-lg transition-colors hover:bg-[#EA580C] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Rit plaatsen..." : "Rit direct publiceren"}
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
        <div className="mx-auto max-w-4xl px-4 py-10 text-sm text-[#94A3B8]">
          Ritformulier laden...
        </div>
      }
    >
      <NewShipmentFormContent />
    </Suspense>
  );
}

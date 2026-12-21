"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Search } from "lucide-react";
import { EUROPE_CITIES } from "@/components/lib/europe-cities";
import { getMapboxToken } from "@/components/lib/supabase-browser";

export interface AddressValue {
  company: string;
  address: string;
  city: string;
  postal_code: string;
  country: string;
  contact_name: string;
  contact_phone: string;
  lat: number;
  lng: number;
}

interface MapboxFeature {
  id: string;
  place_name: string;
  text: string;
  address?: string;
  center: [number, number]; // [lng, lat]
  context?: Array<{ id?: string; text?: string; short_code?: string }>;
}

interface AddressAutocompleteProps {
  title: string;
  accentColor?: "emerald" | "orange";
  value: AddressValue;
  onChange: (next: AddressValue) => void;
}

const COUNTRY_OPTIONS = ["NL", "DE", "BE", "FR", "PL", "IT", "LU", "AT", "CH"];

export function AddressAutocomplete({
  title,
  accentColor = "emerald",
  value,
  onChange,
}: AddressAutocompleteProps) {
  const mapboxToken = getMapboxToken();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<MapboxFeature[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!mapboxToken || query.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
          query.trim()
        )}.json?autocomplete=true&limit=5&types=address,place,postcode&access_token=${encodeURIComponent(
          mapboxToken
        )}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = (await res.json()) as { features?: MapboxFeature[] };
          setSuggestions(data.features ?? []);
          setDropdownOpen(true);
        }
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [mapboxToken, query]);

  const applyMapboxFeature = (feat: MapboxFeature) => {
    const [lng, lat] = feat.center;
    const postcodeCtx = feat.context?.find((c) => c.id?.startsWith("postcode"));
    const placeCtx = feat.context?.find((c) => c.id?.startsWith("place"));
    const countryCtx = feat.context?.find((c) => c.id?.startsWith("country"));

    const streetLine = feat.address ? `${feat.text} ${feat.address}` : feat.text;
    const cityName = placeCtx?.text ?? feat.text;
    const cc = (countryCtx?.short_code ?? value.country).slice(0, 2).toUpperCase();

    onChange({
      ...value,
      address: streetLine,
      city: cityName,
      postal_code: postcodeCtx?.text ?? value.postal_code,
      country: cc,
      lat,
      lng,
    });
    setQuery(feat.place_name);
    setDropdownOpen(false);
  };

  const applyCityPreset = (label: string) => {
    const city = EUROPE_CITIES.find((c) => c.label === label);
    if (!city) return;
    onChange({
      ...value,
      city: city.city,
      country: city.country,
      lat: city.lat,
      lng: city.lng,
    });
  };

  return (
    <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#263554] pb-3">
        <div className="flex items-center gap-2">
          <MapPin
            className={`h-5 w-5 ${
              accentColor === "emerald" ? "text-[#10B981]" : "text-[#F97316]"
            }`}
          />
          <h2 className="text-base font-semibold text-[#F8FAFC]">{title}</h2>
        </div>
        <span className="text-[11px] tabular-nums text-[#94A3B8]">
          {value.lat.toFixed(2)}, {value.lng.toFixed(2)}
        </span>
      </div>

      {/* Mapbox Geocoding search (live when token present) OR quick EU city selector */}
      {mapboxToken ? (
        <div className="relative">
          <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
            Adres zoeken (Mapbox Geocoding)
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => suggestions.length > 0 && setDropdownOpen(true)}
              placeholder="Typ straat, postcode of stad in Europa..."
              className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-10 pr-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
            />
          </div>
          {searching && (
            <div className="mt-1 text-[11px] text-[#94A3B8]">Zoeken...</div>
          )}
          {dropdownOpen && suggestions.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-[10px] border border-[#263554] bg-[#0B1220] shadow-2xl divide-y divide-[#263554]/60">
              {suggestions.map((feat) => (
                <li key={feat.id}>
                  <button
                    type="button"
                    onClick={() => applyMapboxFeature(feat)}
                    className="w-full px-3.5 py-2.5 text-left text-xs text-[#F8FAFC] hover:bg-[#1A2742]"
                  >
                    {feat.place_name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
            Snelle stad-kiezer (zet GPS-coördinaten automatisch)
          </label>
          <select
            value={
              EUROPE_CITIES.find(
                (c) => c.city === value.city && c.country === value.country
              )?.label ?? ""
            }
            onChange={(e) => applyCityPreset(e.target.value)}
            className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          >
            <option value="" className="bg-[#111B2E]">
              Kies een Europese stad (of vul hieronder in)...
            </option>
            {EUROPE_CITIES.map((c) => (
              <option key={c.label} value={c.label} className="bg-[#111B2E]">
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs text-[#94A3B8]">
            Bedrijfsnaam / locatie (optioneel)
          </label>
          <input
            type="text"
            value={value.company}
            onChange={(e) => onChange({ ...value, company: e.target.value })}
            placeholder="Bijv. Autohaus Rhein GmbH"
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-6">
          <label className="mb-1 block text-xs text-[#94A3B8]">
            Straat &amp; huisnummer *
          </label>
          <input
            type="text"
            required
            value={value.address}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder="Höherweg 210"
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-[#94A3B8]">Postcode</label>
          <input
            type="text"
            value={value.postal_code}
            onChange={(e) =>
              onChange({ ...value, postal_code: e.target.value.toUpperCase() })
            }
            placeholder="40233"
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-[#94A3B8]">Plaats *</label>
          <input
            type="text"
            required
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="Düsseldorf"
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-[#94A3B8]">Land *</label>
          <select
            value={value.country}
            onChange={(e) => onChange({ ...value, country: e.target.value })}
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          >
            {COUNTRY_OPTIONS.map((cc) => (
              <option key={cc} value={cc} className="bg-[#111B2E]">
                {cc}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs text-[#94A3B8]">
            Contactpersoon ter plaatse
          </label>
          <input
            type="text"
            value={value.contact_name}
            onChange={(e) =>
              onChange({ ...value, contact_name: e.target.value })
            }
            placeholder="Naam contactpersoon"
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs text-[#94A3B8]">
            Telefoon ter plaatse
          </label>
          <input
            type="tel"
            value={value.contact_phone}
            onChange={(e) =>
              onChange({ ...value, contact_phone: e.target.value })
            }
            placeholder="+49 211 ..."
            className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

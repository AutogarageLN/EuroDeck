"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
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
  center: [number, number];
  context?: Array<{ id?: string; text?: string; short_code?: string }>;
}

interface AddressAutocompleteProps {
  title: string;
  value: AddressValue;
  onChange: (next: AddressValue) => void;
}

const COUNTRY_OPTIONS = ["NL", "DE", "BE", "FR", "PL", "IT", "LU", "AT", "CH"];

export function AddressAutocomplete({
  title,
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
    <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3.5">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
          {value.lat.toFixed(2)}, {value.lng.toFixed(2)}
        </span>
      </div>

      {mapboxToken ? (
        <div className="relative">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Adres zoeken
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => suggestions.length > 0 && setDropdownOpen(true)}
              placeholder="Typ straat, postcode of plaats..."
              className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          {searching && (
            <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Zoeken...
            </div>
          )}
          {dropdownOpen && suggestions.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
              {suggestions.map((feat) => (
                <li key={feat.id}>
                  <button
                    type="button"
                    onClick={() => applyMapboxFeature(feat)}
                    className="w-full px-3 py-2 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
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
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Snelle plaatskeuze (stelt coördinaten in)
          </label>
          <select
            value={
              EUROPE_CITIES.find(
                (c) => c.city === value.city && c.country === value.country
              )?.label ?? ""
            }
            onChange={(e) => applyCityPreset(e.target.value)}
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="">Kies een stad of vul handmatig in...</option>
            {EUROPE_CITIES.map((c) => (
              <option key={c.label} value={c.label}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-6">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Bedrijfsnaam / locatie
          </label>
          <input
            type="text"
            value={value.company}
            onChange={(e) => onChange({ ...value, company: e.target.value })}
            placeholder="Autohaus Rhein GmbH"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-6">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Straat &amp; huisnummer *
          </label>
          <input
            type="text"
            required
            value={value.address}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder="Höherweg 210"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Postcode
          </label>
          <input
            type="text"
            value={value.postal_code}
            onChange={(e) =>
              onChange({ ...value, postal_code: e.target.value.toUpperCase() })
            }
            placeholder="40233"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Plaats *
          </label>
          <input
            type="text"
            required
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="Düsseldorf"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Land *
          </label>
          <select
            value={value.country}
            onChange={(e) => onChange({ ...value, country: e.target.value })}
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            {COUNTRY_OPTIONS.map((cc) => (
              <option key={cc} value={cc}>
                {cc}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Contactpersoon
          </label>
          <input
            type="text"
            value={value.contact_name}
            onChange={(e) =>
              onChange({ ...value, contact_name: e.target.value })
            }
            placeholder="Naam contactpersoon"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Telefoonnummer
          </label>
          <input
            type="tel"
            value={value.contact_phone}
            onChange={(e) =>
              onChange({ ...value, contact_phone: e.target.value })
            }
            placeholder="+49 211 ..."
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>
    </section>
  );
}

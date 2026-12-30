"use client";

import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, ExternalLink, Search, X } from "lucide-react";
import { EUROPE_CITIES } from "@/components/lib/europe-cities";
import { getMapboxToken } from "@/components/lib/supabase-browser";
import type { Json, LocationSearchResult } from "@/types/database";

export interface AddressValue {
  location_id?: string | null;
  company: string;
  address: string;
  city: string;
  postal_code: string;
  country: string;
  contact_name: string;
  contact_phone: string;
  contact_email?: string;
  lat: number | null;
  lng: number | null;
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
  enableLocationsCatalog?: boolean;
  showContactEmail?: boolean;
  onLocationSelected?: (loc: LocationSearchResult | null) => void;
}

const COUNTRY_OPTIONS = ["NL", "DE", "BE", "FR", "PL", "IT", "LU", "AT", "CH"];

const DAY_LABELS: Record<string, string> = {
  mon: "Ma",
  tue: "Di",
  wed: "Wo",
  thu: "Do",
  fri: "Vr",
  sat: "Za",
  sun: "Zo",
};

function formatOpeningHoursSummary(oh: Json | null): string | null {
  if (!oh || typeof oh !== "object" || Array.isArray(oh)) return null;
  const entries = Object.entries(oh as Record<string, unknown>);
  const parts: string[] = [];
  for (const [day, ranges] of entries) {
    if (!Array.isArray(ranges) || ranges.length === 0) continue;
    const formatted = ranges
      .map((r) => (Array.isArray(r) && r.length === 2 ? `${r[0]}–${r[1]}` : ""))
      .filter(Boolean)
      .join(", ");
    if (formatted) {
      parts.push(`${DAY_LABELS[day] ?? day} ${formatted}`);
    }
  }
  return parts.length > 0 ? parts.slice(0, 5).join(" · ") : null;
}

export function AddressAutocomplete({
  title,
  value,
  onChange,
  enableLocationsCatalog = false,
  showContactEmail = false,
  onLocationSelected,
}: AddressAutocompleteProps) {
  const mapboxToken = getMapboxToken();

  // Compound / saved locations search (GET /api/locations)
  const [locQuery, setLocQuery] = useState("");
  const [locResults, setLocResults] = useState<LocationSearchResult[]>([]);
  const [locOpen, setLocOpen] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  const [selectedLoc, setSelectedLoc] = useState<LocationSearchResult | null>(
    null
  );
  const locTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Save as own location state (POST /api/locations)
  const [savingOwnLoc, setSavingOwnLoc] = useState(false);
  const [saveOwnFeedback, setSaveOwnFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Mapbox fallback search
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<MapboxFeature[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextMapboxSearchRef = useRef(false);

  const fetchLocations = async (q: string) => {
    setLocLoading(true);
    try {
      const qs = q.trim()
        ? `?q=${encodeURIComponent(q.trim())}&limit=10`
        : "?limit=10";
      const res = await fetch(`/api/locations${qs}`);
      if (!res.ok) {
        setLocResults([]);
        return;
      }
      const data = (await res.json()) as {
        locations?: LocationSearchResult[];
      };
      setLocResults(data.locations ?? []);
    } catch {
      setLocResults([]);
    } finally {
      setLocLoading(false);
    }
  };

  useEffect(() => {
    if (!enableLocationsCatalog || !locOpen) return;
    if (locTimerRef.current) clearTimeout(locTimerRef.current);
    locTimerRef.current = setTimeout(() => {
      void fetchLocations(locQuery);
    }, 220);
    return () => {
      if (locTimerRef.current) clearTimeout(locTimerRef.current);
    };
  }, [enableLocationsCatalog, locQuery, locOpen]);

  useEffect(() => {
    if (skipNextMapboxSearchRef.current) {
      skipNextMapboxSearchRef.current = false;
      return;
    }
    if (!mapboxToken || query.trim().length < 3) {
      setSuggestions([]);
      setDropdownOpen(false);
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

  const applyCatalogLocation = (loc: LocationSearchResult) => {
    // Resolve lat/lng: prefer catalog coordinates, fallback to matching city preset (never previous value.lat/lng)
    const cityMatch = EUROPE_CITIES.find(
      (c) =>
        c.city.toLowerCase() === loc.city.toLowerCase() &&
        c.country.toLowerCase() === loc.country_code.toLowerCase()
    );
    const lat = loc.lat ?? cityMatch?.lat ?? null;
    const lng = loc.lng ?? cityMatch?.lng ?? null;

    setSelectedLoc(loc);
    setLocQuery(loc.name);
    setLocOpen(false);
    setSaveOwnFeedback(null);
    onLocationSelected?.(loc);

    onChange({
      ...value,
      location_id: loc.id,
      company: loc.name,
      address: loc.address,
      postal_code: loc.postal_code ?? "",
      city: loc.city,
      country: loc.country_code,
      contact_email: loc.aviso_email ?? value.contact_email ?? "",
      lat,
      lng,
    });
  };

  const clearSelectedLocation = () => {
    setSelectedLoc(null);
    setLocQuery("");
    onLocationSelected?.(null);
    onChange({ ...value, location_id: null });
  };

  const handleManualAddressChange = (
    patch: Partial<
      Pick<AddressValue, "address" | "postal_code" | "city" | "country">
    >
  ) => {
    if (selectedLoc) {
      setSelectedLoc(null);
      setLocQuery("");
      onLocationSelected?.(null);
    }
    onChange({
      ...value,
      ...patch,
      location_id: null,
      lat: null,
      lng: null,
    });
  };

  const applyMapboxFeature = (feat: MapboxFeature) => {
    const [lng, lat] = feat.center;
    const postcodeCtx = feat.context?.find((c) => c.id?.startsWith("postcode"));
    const placeCtx = feat.context?.find((c) => c.id?.startsWith("place"));
    const countryCtx = feat.context?.find((c) => c.id?.startsWith("country"));

    const isAddressFeature = feat.id.startsWith("address.");
    const streetLine = feat.address ? `${feat.text} ${feat.address}` : feat.text;
    const cityName = placeCtx?.text ?? feat.text;
    const cc = (countryCtx?.short_code ?? value.country)
      .slice(0, 2)
      .toUpperCase();

    if (selectedLoc) {
      setSelectedLoc(null);
      setLocQuery("");
      onLocationSelected?.(null);
    }
    skipNextMapboxSearchRef.current = true;
    onChange({
      ...value,
      location_id: null,
      address: isAddressFeature ? streetLine : value.address,
      city: cityName,
      postal_code: postcodeCtx?.text ?? value.postal_code,
      country: cc,
      lat,
      lng,
    });
    setQuery(feat.place_name);
    setSuggestions([]);
    setDropdownOpen(false);
  };

  const applyCityPreset = (label: string) => {
    const city = EUROPE_CITIES.find((c) => c.label === label);
    if (!city) return;
    if (selectedLoc) {
      setSelectedLoc(null);
      setLocQuery("");
      onLocationSelected?.(null);
    }
    onChange({
      ...value,
      location_id: null,
      city: city.city,
      country: city.country,
      lat: city.lat,
      lng: city.lng,
    });
  };

  const handleSaveAsOwnLocation = async () => {
    setSaveOwnFeedback(null);
    const name = value.company.trim() || `${value.city.trim()} (${value.address.trim()})`;
    if (!value.address.trim() || !value.city.trim()) {
      setSaveOwnFeedback({
        type: "error",
        text: "Vul eerst straat en plaats in om als eigen locatie op te slaan.",
      });
      return;
    }

    setSavingOwnLoc(true);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location_type: "dealer",
          name,
          address: value.address.trim(),
          postal_code: value.postal_code.trim() || undefined,
          city: value.city.trim(),
          country_code: value.country,
          ...(value.lat != null && value.lng != null
            ? { lat: value.lat, lng: value.lng }
            : {}),
          aviso_email: value.contact_email?.trim() || undefined,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        location_id?: string;
        error?: string;
      } | null;

      if (!res.ok) {
        throw new Error(body?.error ?? "Opslaan als eigen locatie mislukt.");
      }
      if (body?.location_id) {
        onChange({ ...value, location_id: body.location_id });
      }
      setSaveOwnFeedback({
        type: "success",
        text: `Locatie "${name}" opgeslagen als eigen locatie.`,
      });
    } catch (err) {
      setSaveOwnFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Kon eigen locatie niet opslaan.",
      });
    } finally {
      setSavingOwnLoc(false);
    }
  };

  const hoursSummary = selectedLoc
    ? formatOpeningHoursSummary(selectedLoc.opening_hours)
    : null;

  return (
    <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3.5">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
          {value.lat != null && value.lng != null
            ? `${value.lat.toFixed(2)}, ${value.lng.toFixed(2)}`
            : "Locatie kiezen"}
        </span>
      </div>

      {/* Compound / Saved Locations Catalog Search (GET /api/locations) */}
      {enableLocationsCatalog && (
        <div className="space-y-2">
          <div className="relative">
            <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
              Zoek compound of eigen locatie (optioneel)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={locQuery}
                onFocus={() => setLocOpen(true)}
                onChange={(e) => {
                  setLocQuery(e.target.value);
                  setLocOpen(true);
                }}
                placeholder="Zoek bijv. Bremerhaven, Weeze of opgeslagen locatie..."
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {locQuery && (
                <button
                  type="button"
                  onClick={() => {
                    clearSelectedLocation();
                    setLocOpen(false);
                  }}
                  aria-label="Wis locatiekeuze"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {locOpen && (
              <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>
                    {locLoading
                      ? "Locaties zoeken..."
                      : `${locResults.length} locaties gevonden`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLocOpen(false)}
                    className="hover:text-[var(--text-primary)]"
                  >
                    Sluiten
                  </button>
                </div>

                {locResults.length === 0 && !locLoading ? (
                  <div className="px-3 py-3 text-[12px] text-[var(--text-secondary)]">
                    Geen compound of eigen locatie gevonden. Gebruik het
                    adresveld hieronder.
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {locResults.map((loc) => (
                      <li key={loc.id}>
                        <button
                          type="button"
                          onClick={() => applyCatalogLocation(loc)}
                          className="w-full px-3 py-2.5 text-left hover:bg-[var(--bg-elevated)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {loc.name}
                            </span>
                            <span className="shrink-0 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                              {loc.is_own ? "Eigen" : "Compound"}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--text-secondary)]">
                            <span>
                              {loc.address}, {loc.city} ({loc.country_code})
                            </span>
                            {loc.aviso_hours != null && (
                              <span className="tabular-nums text-[var(--text-primary)]">
                                · Aviso {loc.aviso_hours}u vooraf
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Selected Compound Metadata Strip */}
          {selectedLoc && (
            <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[12px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {selectedLoc.name}
                  </span>
                  <span className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    {selectedLoc.is_own ? "Eigen" : "Compound"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearSelectedLocation}
                  className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                >
                  Koppel los
                </button>
              </div>
              {hoursSummary && (
                <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                  Openingstijden: {hoursSummary} ({selectedLoc.timezone})
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                {selectedLoc.aviso_hours != null && (
                  <span className="tabular-nums text-[var(--text-primary)]">
                    Aanmeldtermijn: {selectedLoc.aviso_hours} uur vooraf
                  </span>
                )}
                {selectedLoc.pickup_code_required && (
                  <span className="font-medium text-[var(--status-warning)]">
                    Vrijgavecode verplicht
                    {selectedLoc.pickup_code_hint
                      ? ` (${selectedLoc.pickup_code_hint})`
                      : ""}
                  </span>
                )}
                {selectedLoc.planning_url && (
                  <a
                    href={selectedLoc.planning_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline"
                  >
                    Tijdslot-portaal <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mapbox Geocoding OR quick EU city selector */}
      {mapboxToken ? (
        <div className="relative">
          <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
            Adres zoeken (Mapbox)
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
            onChange={(e) =>
              handleManualAddressChange({ address: e.target.value })
            }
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
              handleManualAddressChange({
                postal_code: e.target.value.toUpperCase(),
              })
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
            onChange={(e) =>
              handleManualAddressChange({ city: e.target.value })
            }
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
            onChange={(e) =>
              handleManualAddressChange({ country: e.target.value })
            }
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

        {showContactEmail && (
          <div className="sm:col-span-6">
            <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
              E-mailadres ophaalpunt (voor aviso-aanmelding)
            </label>
            <input
              type="email"
              value={value.contact_email ?? ""}
              onChange={(e) =>
                onChange({ ...value, contact_email: e.target.value })
              }
              placeholder="dispatch@compound.de"
              className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Save as own location button */}
      {enableLocationsCatalog && !selectedLoc && (
        <div className="pt-1 space-y-2">
          <button
            type="button"
            disabled={savingOwnLoc}
            onClick={handleSaveAsOwnLocation}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] disabled:opacity-50"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            {savingOwnLoc ? "Opslaan..." : "Bewaar als eigen locatie"}
          </button>

          {saveOwnFeedback && (
            <div
              className={`rounded-[8px] border px-3 py-2 text-[12px] ${
                saveOwnFeedback.type === "success"
                  ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
                  : "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
              }`}
            >
              {saveOwnFeedback.text}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookMarked, Loader2, MapPin, Search, X } from "lucide-react";
import { EUROPE_CITIES } from "@/components/lib/europe-cities";
import {
  geocodeAddress,
  searchPlaces,
  type GeocodedPlace,
} from "@/lib/locations/geocode";
import type { LocationSearchResult } from "@/types/database";

export interface RememberLocationPayload {
  name?: string;
  address: string;
  postal_code?: string;
  city: string;
  country_code: string;
}

export interface DriverPlaceSelection {
  /** Volledige tekst in het formulier (blijft privé in de browser/adresboek). */
  displayText: string;
  /** Enkel plaats + landcode ("Venlo, NL") voor op de openbare kaart. */
  mapLabel: string;
  /** Opgeloste coördinaten (worden met roundForMap afgerond vóór opslaan). */
  coords: { lat: number; lng: number } | null;
  /** Payload voor POST /api/locations/remember, of null bij catalogus/GPS. */
  remember: RememberLocationPayload | null;
}

interface DriverPlaceInputProps {
  id: string;
  label: string;
  placeholder: string;
  text: string;
  mapboxToken: string | null | undefined;
  supabaseReady: boolean;
  actionSlot?: React.ReactNode;
  onTextChange: (next: string) => void;
  onSelect: (selection: DriverPlaceSelection) => void;
  onClear?: () => void;
}

export function DriverPlaceInput({
  id,
  label,
  placeholder,
  text,
  mapboxToken,
  supabaseReady,
  actionSlot,
  onTextChange,
  onSelect,
  onClear,
}: DriverPlaceInputProps) {
  const [open, setOpen] = useState(false);
  const [bookResults, setBookResults] = useState<LocationSearchResult[]>([]);
  const [placeResults, setPlaceResults] = useState<GeocodedPlace[]>([]);
  const [loadingBook, setLoadingBook] = useState(false);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [resolvingEntry, setResolvingEntry] = useState(false);
  const [mapboxFailed, setMapboxFailed] = useState(false);

  const boxRef = useRef<HTMLDivElement | null>(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // Suggesties ophalen: eerst GET /api/locations?q=, daaronder searchPlaces (debounce 250ms, abort vorige)
  useEffect(() => {
    if (!open) return;
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const q = text.trim();
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      const tasks: Promise<void>[] = [];

      if (supabaseReady) {
        setLoadingBook(true);
        tasks.push(
          (async () => {
            try {
              const qs = q
                ? `?q=${encodeURIComponent(q)}&limit=8`
                : "?limit=8";
              const res = await fetch(`/api/locations${qs}`, {
                signal: controller.signal,
              });
              if (controller.signal.aborted) return;
              if (res.ok) {
                const data = (await res.json()) as {
                  locations?: LocationSearchResult[];
                };
                setBookResults(data.locations ?? []);
              } else {
                setBookResults([]);
              }
            } catch {
              if (!controller.signal.aborted) setBookResults([]);
            } finally {
              if (!controller.signal.aborted) setLoadingBook(false);
            }
          })()
        );
      } else {
        setBookResults([]);
      }

      if (mapboxToken && q.length >= 2) {
        setLoadingPlaces(true);
        tasks.push(
          (async () => {
            try {
              const places = await searchPlaces(q, mapboxToken, controller.signal);
              if (controller.signal.aborted) return;
              setPlaceResults(places);
              setMapboxFailed(false);
            } catch {
              if (!controller.signal.aborted) {
                setPlaceResults([]);
                setMapboxFailed(true);
              }
            } finally {
              if (!controller.signal.aborted) setLoadingPlaces(false);
            }
          })()
        );
      } else {
        setPlaceResults([]);
        setLoadingPlaces(false);
        setMapboxFailed(false);
      }

      await Promise.all(tasks);
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, text, mapboxToken, supabaseReady]);

  // Fallback-steden als Mapbox-token ontbreekt of faalt
  const fallbackCities = useMemo(() => {
    const useFallback = !mapboxToken || mapboxFailed;
    if (!useFallback) return [];
    const q = text.trim().toLowerCase();
    if (!q) return EUROPE_CITIES.slice(0, 8);
    return EUROPE_CITIES.filter((c) => c.label.toLowerCase().includes(q)).slice(
      0,
      8
    );
  }, [mapboxToken, mapboxFailed, text]);

  const handlePickLocation = async (loc: LocationSearchResult) => {
    skipNextFetchRef.current = true;
    setOpen(false);

    const mapLabel = `${loc.city}, ${loc.country_code}`;
    const displayText = loc.address
      ? `${loc.name} — ${loc.address}, ${loc.city}`
      : loc.name.toLowerCase().includes(loc.city.toLowerCase())
      ? `${loc.name} (${loc.country_code})`
      : `${loc.name} — ${loc.city} (${loc.country_code})`;

    const remember: RememberLocationPayload | null = loc.is_own
      ? {
          ...(loc.name.trim().length >= 2 ? { name: loc.name.trim() } : {}),
          address: loc.address ?? "",
          ...(loc.postal_code ? { postal_code: loc.postal_code } : {}),
          city: loc.city,
          country_code: loc.country_code,
        }
      : null;

    if (loc.lat != null && loc.lng != null) {
      onSelect({
        displayText,
        mapLabel,
        coords: { lat: loc.lat, lng: loc.lng },
        remember,
      });
      return;
    }

    // Adresboekregel zonder eigen lat/lng oplossen met geocodeAddress (niet opslaan in adresboek!)
    setResolvingEntry(true);
    try {
      let resolvedCoords: { lat: number; lng: number } | null = null;
      if (mapboxToken) {
        const place = await geocodeAddress(
          {
            address: loc.address,
            postal_code: loc.postal_code,
            city: loc.city,
            country_code: loc.country_code,
          },
          mapboxToken
        );
        if (place) {
          resolvedCoords = { lat: place.lat, lng: place.lng };
        }
      }
      if (!resolvedCoords) {
        const cityMatch = EUROPE_CITIES.find(
          (c) =>
            c.city.toLowerCase() === loc.city.toLowerCase() &&
            c.country.toLowerCase() === loc.country_code.toLowerCase()
        );
        if (cityMatch) {
          resolvedCoords = { lat: cityMatch.lat, lng: cityMatch.lng };
        }
      }
      onSelect({
        displayText,
        mapLabel,
        coords: resolvedCoords,
        remember,
      });
    } catch {
      onSelect({
        displayText,
        mapLabel,
        coords: null,
        remember,
      });
    } finally {
      setResolvingEntry(false);
    }
  };

  const handlePickPlace = (place: GeocodedPlace) => {
    skipNextFetchRef.current = true;
    setOpen(false);
    onSelect({
      displayText: place.label,
      mapLabel: place.mapLabel,
      coords: { lat: place.lat, lng: place.lng },
      remember: {
        address: place.address,
        ...(place.postal_code ? { postal_code: place.postal_code } : {}),
        city: place.city,
        country_code: place.country_code,
      },
    });
  };

  const handlePickFallbackCity = (city: (typeof EUROPE_CITIES)[number]) => {
    skipNextFetchRef.current = true;
    setOpen(false);
    onSelect({
      displayText: city.label,
      mapLabel: `${city.city}, ${city.country}`,
      coords: { lat: city.lat, lng: city.lng },
      remember: {
        address: "",
        city: city.city,
        country_code: city.country,
      },
    });
  };

  const hasAnySuggestions =
    bookResults.length > 0 ||
    placeResults.length > 0 ||
    fallbackCities.length > 0;
  const isBusy = loadingBook || loadingPlaces || resolvingEntry;

  return (
    <div ref={boxRef} className="relative">
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[12px] text-[var(--text-secondary)]">
          {label}
        </label>
        {actionSlot}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input
          id={id}
          type="text"
          autoComplete="off"
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onTextChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="h-12 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-9 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />
        <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {isBusy && (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" />
          )}
          {text && !resolvingEntry && (
            <button
              type="button"
              aria-label="Wis invoer"
              onClick={() => {
                onTextChange("");
                onClear?.();
                setOpen(false);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {open && (hasAnySuggestions || loadingBook || loadingPlaces) && (
        <div className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {/* Groep 1: Eigen adresboek & bekende compounds (GET /api/locations) */}
          {bookResults.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                <BookMarked className="h-3 w-3" />
                <span>Adresboek &amp; locaties</span>
              </div>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {bookResults.map((loc) => (
                  <li key={loc.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => void handlePickLocation(loc)}
                      className="flex min-h-[48px] w-full flex-col justify-center px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {loc.name}
                        </span>
                        <span className="shrink-0 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {loc.is_own ? "Eigen" : "Compound"}
                        </span>
                      </div>
                      <span className="truncate text-[11px] text-[var(--text-secondary)]">
                        {[loc.address, loc.postal_code, loc.city]
                          .filter(Boolean)
                          .join(", ")}{" "}
                        ({loc.country_code})
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Groep 2: Mapbox plaatsen & adressen */}
          {placeResults.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                <MapPin className="h-3 w-3" />
                <span>Adressen &amp; plaatsen</span>
              </div>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {placeResults.map((place) => (
                  <li key={`${place.label}-${place.lat}-${place.lng}`}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePickPlace(place)}
                      className="flex min-h-[48px] w-full flex-col justify-center px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                    >
                      <span className="truncate text-[13px] text-[var(--text-primary)]">
                        {place.label}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Op kaart: {place.mapLabel}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Groep 3: Fallback stedenlijst zonder Mapbox-token of bij fout */}
          {fallbackCities.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                <MapPin className="h-3 w-3" />
                <span>Plaatsen</span>
              </div>
              <ul className="divide-y divide-[var(--border-subtle)]">
                {fallbackCities.map((c) => (
                  <li key={c.label}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePickFallbackCity(c)}
                      className="flex min-h-[44px] w-full items-center px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      {c.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!hasAnySuggestions && (loadingBook || loadingPlaces) && (
            <div className="px-3 py-3 text-[12px] text-[var(--text-secondary)]">
              Zoeken...
            </div>
          )}
        </div>
      )}
    </div>
  );
}

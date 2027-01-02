"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import type { CatalogVersion } from "@/lib/vehicles/catalog";

interface VehicleCatalogFieldsProps {
  make: string;
  model: string;
  selectedVersionId: string | null;
  onMakeChange: (nextMake: string) => void;
  onModelChange: (nextModel: string) => void;
  onSelectVersion: (version: CatalogVersion | null) => void;
}

function filterMatches(options: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  // Leeg of al gekozen: de hele lijst, zodat je ook iets anders kunt kiezen.
  if (!q || options.some((o) => o.toLowerCase() === q)) return options;
  const starts: string[] = [];
  const contains: string[] = [];
  for (const opt of options) {
    const lower = opt.toLowerCase();
    if (lower.startsWith(q)) starts.push(opt);
    else if (lower.includes(q)) contains.push(opt);
  }
  return [...starts, ...contains];
}

export function VehicleCatalogFields({
  make,
  model,
  selectedVersionId,
  onMakeChange,
  onModelChange,
  onSelectVersion,
}: VehicleCatalogFieldsProps) {
  const [makes, setMakes] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [versions, setVersions] = useState<CatalogVersion[]>([]);

  const [makeOpen, setMakeOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [versionQuery, setVersionQuery] = useState("");

  const makeBoxRef = useRef<HTMLDivElement | null>(null);
  const modelBoxRef = useRef<HTMLDivElement | null>(null);
  const versionBoxRef = useRef<HTMLDivElement | null>(null);

  // Sluit dropdowns bij klik buiten het veld
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (makeBoxRef.current && !makeBoxRef.current.contains(target)) {
        setMakeOpen(false);
      }
      if (modelBoxRef.current && !modelBoxRef.current.contains(target)) {
        setModelOpen(false);
      }
      if (versionBoxRef.current && !versionBoxRef.current.contains(target)) {
        setVersionOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // 1. Laad merkenlijst eenmalig (stille terugval naar vrij tekstveld bij 401/fout)
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/vehicles/catalog", {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { makes?: string[] };
        if (Array.isArray(data.makes)) setMakes(data.makes);
      } catch {
        // Stille terugval naar vrij tekstveld
      }
    })();
    return () => controller.abort();
  }, []);

  // 2. Laad modellen voor het gekozen/getypte merk
  useEffect(() => {
    const trimmed = make.trim();
    if (!trimmed) {
      setModels([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/vehicles/catalog?make=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setModels([]);
          return;
        }
        const data = (await res.json()) as { models?: string[] };
        setModels(Array.isArray(data.models) ? data.models : []);
      } catch {
        // Genegeerd bij abort of netwerkfout
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [make]);

  // 3. Laad uitvoeringen voor merk + model
  useEffect(() => {
    const trimmedMake = make.trim();
    const trimmedModel = model.trim();
    if (!trimmedMake || !trimmedModel) {
      setVersions([]);
      setVersionQuery("");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/vehicles/catalog?make=${encodeURIComponent(
            trimmedMake
          )}&model=${encodeURIComponent(trimmedModel)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setVersions([]);
          return;
        }
        const data = (await res.json()) as { versions?: CatalogVersion[] };
        setVersions(Array.isArray(data.versions) ? data.versions : []);
      } catch {
        // Genegeerd bij abort of netwerkfout
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [make, model]);

  // Synchroniseer invoertekst wanneer geselecteerde uitvoering van buitenaf gereset wordt
  useEffect(() => {
    if (!selectedVersionId) {
      setVersionQuery("");
    }
  }, [selectedVersionId]);

  const filteredMakes = useMemo(() => filterMatches(makes, make), [makes, make]);
  const filteredModels = useMemo(
    () => filterMatches(models, model),
    [models, model]
  );

  const selectedVersion = useMemo(
    () => versions.find((v) => v.id === selectedVersionId) ?? null,
    [versions, selectedVersionId]
  );

  const filteredVersions = useMemo(() => {
    const q = versionQuery.trim().toLowerCase();
    if (!q || (selectedVersion && q === selectedVersion.label.toLowerCase())) {
      return versions;
    }
    return versions.filter((v) => v.label.toLowerCase().includes(q));
  }, [versions, versionQuery, selectedVersion]);

  return (
    <>
      {/* Merk (doorzoekbaar + vrij in te typen) */}
      <div ref={makeBoxRef} className="relative sm:col-span-3">
        <label
          htmlFor="vehicle-make"
          className="mb-1 block text-[12px] text-[var(--text-secondary)]"
        >
          Merk *
        </label>
        <div className="relative">
          <input
            id="vehicle-make"
            type="text"
            required
            autoComplete="off"
            value={make}
            onFocus={() => makes.length > 0 && setMakeOpen(true)}
            onChange={(e) => {
              onMakeChange(e.target.value);
              if (makes.length > 0) setMakeOpen(true);
            }}
            placeholder="Bijv. Volkswagen"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-3 pr-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {makes.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toon merkenlijst"
              onClick={() => setMakeOpen((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {makeOpen && filteredMakes.length > 0 && (
          <ul className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {filteredMakes.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onMakeChange(item);
                    setMakeOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Model (doorzoekbaar + vrij in te typen) */}
      <div ref={modelBoxRef} className="relative sm:col-span-3">
        <label
          htmlFor="vehicle-model"
          className="mb-1 block text-[12px] text-[var(--text-secondary)]"
        >
          Model *
        </label>
        <div className="relative">
          <input
            id="vehicle-model"
            type="text"
            required
            autoComplete="off"
            value={model}
            onFocus={() => models.length > 0 && setModelOpen(true)}
            onChange={(e) => {
              onModelChange(e.target.value);
              if (models.length > 0) setModelOpen(true);
            }}
            placeholder="Bijv. Golf"
            className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-3 pr-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          {models.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toon modellenlijst"
              onClick={() => setModelOpen((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {modelOpen && filteredModels.length > 0 && (
          <ul className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
            {filteredModels.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onModelChange(item);
                    setModelOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Uitvoering (doorzoekbare keuzelijst zodra er uitvoeringen zijn voor merk + model) */}
      {versions.length > 0 && (
        <div ref={versionBoxRef} className="relative sm:col-span-6">
          <label
            htmlFor="vehicle-version"
            className="mb-1 block text-[12px] text-[var(--text-secondary)]"
          >
            Uitvoering (vult gewicht en maten in)
          </label>
          <div className="relative">
            <input
              id="vehicle-version"
              type="text"
              autoComplete="off"
              value={versionQuery}
              onFocus={() => setVersionOpen(true)}
              onChange={(e) => {
                setVersionQuery(e.target.value);
                setVersionOpen(true);
                if (!e.target.value.trim() && selectedVersionId) {
                  onSelectVersion(null);
                }
              }}
              placeholder="Kies carrosserie en bouwjaar om gewicht en maten in te vullen..."
              className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-3 pr-14 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {(versionQuery || selectedVersionId) && (
                <button
                  type="button"
                  aria-label="Wis gekozen uitvoering"
                  onClick={() => {
                    setVersionQuery("");
                    onSelectVersion(null);
                    setVersionOpen(false);
                  }}
                  className="p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Toon uitvoeringen"
                onClick={() => setVersionOpen((v) => !v)}
                className="p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {versionOpen && filteredVersions.length > 0 && (
            <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
              {filteredVersions.map((ver) => {
                const isSelected = ver.id === selectedVersionId;
                const meta = [
                  ver.weight_kg ? `${ver.weight_kg} kg` : null,
                  ver.width_mm && ver.height_mm
                    ? `${ver.width_mm} × ${ver.height_mm} mm`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={ver.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setVersionQuery(ver.label);
                        onSelectVersion(ver);
                        setVersionOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                          : "text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                      }`}
                    >
                      <div className="text-[13px] font-medium">{ver.label}</div>
                      {meta && (
                        <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                          {meta}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

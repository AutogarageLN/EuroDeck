"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Minus, Plus, RotateCcw } from "lucide-react";
import { getMapboxToken } from "@/components/lib/supabase-browser";
import type { LiveDriver } from "@/components/lib/types";

export interface MapBounds {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

interface EuropeMapCanvasProps {
  drivers: LiveDriver[];
  selectedDriverId: string | null;
  onSelectDriver: (driver: LiveDriver) => void;
  onBoundsChange?: (bounds: MapBounds) => void;
}

// Bounding box for the Western & Central Europe vector fallback projection
const FALLBACK_BOUNDS = {
  minLng: -3.5,
  maxLng: 22.5,
  minLat: 43.2,
  maxLat: 56.5,
};

function projectToSvg(lat: number, lng: number, width = 1000, height = 720) {
  const x =
    ((lng - FALLBACK_BOUNDS.minLng) /
      (FALLBACK_BOUNDS.maxLng - FALLBACK_BOUNDS.minLng)) *
    width;
  // Mercator Y scaling for visually natural Europe proportions
  const toMercY = (deg: number) =>
    Math.log(Math.tan(Math.PI / 4 + (deg * Math.PI) / 360));
  const yMin = toMercY(FALLBACK_BOUNDS.minLat);
  const yMax = toMercY(FALLBACK_BOUNDS.maxLat);
  const y = (1 - (toMercY(lat) - yMin) / (yMax - yMin)) * height;
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
  };
}

// Simplified dark-theme stylized silhouettes for major European regions in the fallback view
const EUROPE_POLYGONS: Array<{ id: string; label?: string; coords: Array<[number, number]> }> = [
  {
    id: "uk",
    coords: [
      [-5.5, 50.0], [-2.0, 50.6], [1.6, 51.2], [1.7, 52.8], [-1.5, 55.6], [-4.8, 55.8], [-5.2, 51.6],
    ],
  },
  {
    id: "france",
    label: "FR",
    coords: [
      [-1.8, 43.3], [3.2, 42.5], [7.5, 43.7], [7.0, 46.2], [8.2, 48.9], [6.0, 49.5],
      [2.5, 51.0], [-1.5, 49.6], [-4.5, 48.4], [-1.5, 46.0],
    ],
  },
  {
    id: "benelux",
    label: "NL / BE",
    coords: [
      [2.5, 51.0], [3.4, 51.4], [4.6, 52.9], [6.8, 53.4], [7.2, 52.2], [6.0, 50.8],
      [6.4, 49.6], [5.8, 49.5], [4.0, 50.0],
    ],
  },
  {
    id: "germany",
    label: "DE",
    coords: [
      [6.0, 50.8], [7.2, 52.2], [6.8, 53.4], [8.6, 54.9], [10.0, 54.8], [14.3, 53.9],
      [14.9, 51.1], [12.1, 50.2], [13.8, 48.6], [12.9, 47.5], [10.2, 47.4], [7.6, 47.6],
      [8.2, 48.9], [6.4, 49.6],
    ],
  },
  {
    id: "poland",
    label: "PL",
    coords: [
      [14.3, 53.9], [18.9, 54.5], [22.8, 54.3], [23.9, 51.8], [22.7, 49.1],
      [18.8, 49.5], [15.0, 50.9],
    ],
  },
  {
    id: "czech-austria-ch",
    label: "CH / AT",
    coords: [
      [6.0, 46.2], [7.6, 47.6], [10.2, 47.4], [12.9, 47.5], [13.8, 48.6],
      [12.1, 50.2], [15.0, 50.9], [18.8, 49.5], [17.0, 48.0], [16.4, 46.9],
      [13.7, 46.5], [10.5, 46.5], [8.5, 45.9], [7.0, 46.0],
    ],
  },
  {
    id: "italy-north",
    label: "IT",
    coords: [
      [7.5, 43.7], [8.5, 45.9], [10.5, 46.5], [13.7, 46.5], [13.8, 45.6],
      [12.5, 44.0], [14.2, 42.6], [11.5, 42.4], [9.5, 44.1],
    ],
  },
  {
    id: "denmark",
    coords: [
      [8.4, 54.9], [8.2, 57.0], [10.6, 57.6], [11.0, 55.6], [10.0, 54.8],
    ],
  },
];

const REFERENCE_HUBS: Array<{ name: string; lat: number; lng: number }> = [
  { name: "Amsterdam", lat: 52.3676, lng: 4.9041 },
  { name: "Rotterdam", lat: 51.9244, lng: 4.4777 },
  { name: "Brussel", lat: 50.8503, lng: 4.3517 },
  { name: "Düsseldorf", lat: 51.2277, lng: 6.7735 },
  { name: "Frankfurt", lat: 50.1109, lng: 8.6821 },
  { name: "München", lat: 48.1351, lng: 11.582 },
  { name: "Berlijn", lat: 52.52, lng: 13.405 },
  { name: "Parijs", lat: 48.8566, lng: 2.3522 },
  { name: "Milaan", lat: 45.4642, lng: 9.19 },
  { name: "Poznań", lat: 52.4064, lng: 16.9252 },
];

export function EuropeMapCanvas({
  drivers,
  selectedDriverId,
  onSelectDriver,
  onBoundsChange,
}: EuropeMapCanvasProps) {
  const mapboxToken = getMapboxToken();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapboxInstanceRef = useRef<import("mapbox-gl").Map | null>(null);
  const markersRef = useRef<import("mapbox-gl").Marker[]>([]);
  const [mapboxError, setMapboxError] = useState(false);

  // Interactive zoom/pan state for the vector fallback map
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const selectedDriver = useMemo(
    () => drivers.find((d) => d.id === selectedDriverId) ?? null,
    [drivers, selectedDriverId]
  );

  // Initialize Mapbox GL JS when a valid token is present
  useEffect(() => {
    if (!mapboxToken || !mapContainerRef.current) return;

    let isMounted = true;

    (async () => {
      try {
        const mapboxgl = (await import("mapbox-gl")).default;

        if (!isMounted || !mapContainerRef.current) return;

        mapboxgl.accessToken = mapboxToken;
        const map = new mapboxgl.Map({
          container: mapContainerRef.current,
          style: "mapbox://styles/mapbox/dark-v11",
          center: [7.4, 50.6],
          zoom: 5.1,
          minZoom: 3.5,
          maxZoom: 15,
        });

        map.addControl(new mapboxgl.NavigationControl(), "bottom-right");

        map.on("load", () => {
          map.addSource("selected-route", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          map.addLayer({
            id: "selected-route-line",
            type: "line",
            source: "selected-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#F97316",
              "line-width": 3,
              "line-dasharray": [2, 2],
              "line-opacity": 0.9,
            },
          });
        });

        map.on("moveend", () => {
          const b = map.getBounds();
          if (b && onBoundsChange) {
            onBoundsChange({
              minLat: b.getSouth(),
              minLng: b.getWest(),
              maxLat: b.getNorth(),
              maxLng: b.getEast(),
            });
          }
        });

        mapboxInstanceRef.current = map;
      } catch {
        if (isMounted) setMapboxError(true);
      }
    })();

    return () => {
      isMounted = false;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      if (mapboxInstanceRef.current) {
        mapboxInstanceRef.current.remove();
        mapboxInstanceRef.current = null;
      }
    };
  }, [mapboxToken, onBoundsChange]);

  // Sync Mapbox markers and route line when drivers or selection changes
  useEffect(() => {
    const map = mapboxInstanceRef.current;
    if (!map || !mapboxToken || mapboxError) return;

    let cancelled = false;
    (async () => {
      const mapboxgl = (await import("mapbox-gl")).default;
      if (cancelled) return;

      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      drivers.forEach((driver) => {
        const isSelected = driver.id === selectedDriverId;
        const el = document.createElement("button");
        el.type = "button";
        el.className = "group relative flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold shadow-lg transition-transform hover:scale-110";
        el.style.backgroundColor = isSelected ? "#F97316" : "#111B2E";
        el.style.color = "#F8FAFC";
        el.style.border = isSelected
          ? "2px solid #F8FAFC"
          : "2px solid #10B981";
        el.style.cursor = "pointer";
        el.innerHTML = `<span style="width:7px;height:7px;border-radius:9999px;background:${
          isSelected ? "#0B1220" : "#10B981"
        };display:inline-block;"></span><span style="font-variant-numeric:tabular-nums;">${
          driver.free_spots
        }p</span>`;
        el.title = `${driver.company_name} (${driver.current_label})`;
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectDriver(driver);
        });

        const marker = new mapboxgl.Marker({ element: el })
          .setLngLat([driver.current_lng, driver.current_lat])
          .addTo(map);
        markersRef.current.push(marker);
      });

      const routeSource = map.getSource("selected-route") as
        | import("mapbox-gl").GeoJSONSource
        | undefined;
      if (routeSource) {
        if (
          selectedDriver &&
          selectedDriver.destination_lat != null &&
          selectedDriver.destination_lng != null
        ) {
          routeSource.setData({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {},
                geometry: {
                  type: "LineString",
                  coordinates: [
                    [selectedDriver.current_lng, selectedDriver.current_lat],
                    [
                      selectedDriver.destination_lng,
                      selectedDriver.destination_lat,
                    ],
                  ],
                },
              },
            ],
          });
          map.flyTo({
            center: [selectedDriver.current_lng, selectedDriver.current_lat],
            zoom: Math.max(map.getZoom(), 5.8),
            duration: 700,
          });
        } else {
          routeSource.setData({ type: "FeatureCollection", features: [] });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [drivers, selectedDriver, selectedDriverId, mapboxToken, mapboxError, onSelectDriver]);

  // If live Mapbox token works, render the Mapbox container
  if (mapboxToken && !mapboxError) {
    return (
      <div className="relative h-full w-full bg-[#080E1A]">
        <div ref={mapContainerRef} className="h-full w-full" />
      </div>
    );
  }

  // Fallback Interactive Europe Vector Map (used when NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN is not set yet)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const selectedStart = selectedDriver
    ? projectToSvg(selectedDriver.current_lat, selectedDriver.current_lng)
    : null;
  const selectedEnd =
    selectedDriver &&
    selectedDriver.destination_lat != null &&
    selectedDriver.destination_lng != null
      ? projectToSvg(
          selectedDriver.destination_lat,
          selectedDriver.destination_lng
        )
      : null;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#070D19] select-none cursor-grab active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Subtle coordinate grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, #263554 1px, transparent 1px), linear-gradient(to bottom, #263554 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Interactive Zoomable / Pannable Layer */}
      <div
        className="relative h-full w-full transition-transform duration-150 ease-out"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "center center",
        }}
      >
        <svg
          viewBox="0 0 1000 720"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-label="Interactieve Europa-kaart met beschikbare autotransporteurs"
        >
          <defs>
            <radialGradient id="corridorGlow" cx="48%" cy="42%" r="55%">
              <stop offset="0%" stopColor="#1A2742" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#070D19" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect width="1000" height="720" fill="url(#corridorGlow)" />

          {/* Stylized European Landmasses */}
          {EUROPE_POLYGONS.map((poly) => {
            const pts = poly.coords
              .map(([lng, lat]) => {
                const { x, y } = projectToSvg(lat, lng);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(" ");
            return (
              <polygon
                key={poly.id}
                points={pts}
                fill="#111B2E"
                stroke="#263554"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            );
          })}

          {/* Major European Highway Corridors (visual depth) */}
          <g stroke="#1E2D4A" strokeWidth="1.2" strokeDasharray="4 4" fill="none">
            {/* A1/E19 Paris - Brussels - Antwerp - Amsterdam */}
            <path
              d={(() => {
                const pts = [
                  projectToSvg(48.8566, 2.3522),
                  projectToSvg(50.8503, 4.3517),
                  projectToSvg(51.2194, 4.4025),
                  projectToSvg(52.3676, 4.9041),
                ];
                return `M ${pts.map((p) => `${p.x} ${p.y}`).join(" L ")}`;
              })()}
            />
            {/* A3/A12 Rotterdam - Duisburg - Frankfurt - Munich - Milan */}
            <path
              d={(() => {
                const pts = [
                  projectToSvg(51.9244, 4.4777),
                  projectToSvg(51.4344, 6.7623),
                  projectToSvg(50.1109, 8.6821),
                  projectToSvg(48.1351, 11.582),
                  projectToSvg(45.4642, 9.19),
                ];
                return `M ${pts.map((p) => `${p.x} ${p.y}`).join(" L ")}`;
              })()}
            />
            {/* A2 Amsterdam - Berlin - Poznan */}
            <path
              d={(() => {
                const pts = [
                  projectToSvg(52.3676, 4.9041),
                  projectToSvg(52.52, 13.405),
                  projectToSvg(52.4064, 16.9252),
                ];
                return `M ${pts.map((p) => `${p.x} ${p.y}`).join(" L ")}`;
              })()}
            />
          </g>

          {/* Subtle City Hub Reference Dots */}
          {REFERENCE_HUBS.map((hub) => {
            const { x, y } = projectToSvg(hub.lat, hub.lng);
            return (
              <g key={hub.name} className="pointer-events-none">
                <circle cx={x} cy={y} r="2.2" fill="#3B4F78" />
                <text
                  x={x + 6}
                  y={y + 3}
                  fontSize="10"
                  fill="#64748B"
                  fontFamily="Inter, sans-serif"
                  fontWeight="500"
                >
                  {hub.name}
                </text>
              </g>
            );
          })}

          {/* Selected Driver Route Vector */}
          {selectedStart && selectedEnd && (
            <g>
              <line
                x1={selectedStart.x}
                y1={selectedStart.y}
                x2={selectedEnd.x}
                y2={selectedEnd.y}
                stroke="#F97316"
                strokeWidth="3"
                strokeDasharray="7 5"
                strokeLinecap="round"
              />
              <circle
                cx={selectedEnd.x}
                cy={selectedEnd.y}
                r="6"
                fill="#0B1220"
                stroke="#F97316"
                strokeWidth="2.5"
              />
              <text
                x={selectedEnd.x}
                y={selectedEnd.y - 12}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#F8FAFC"
              >
                {selectedDriver?.destination_label}
              </text>
            </g>
          )}

          {/* Interactive Driver Pins */}
          {drivers.map((driver) => {
            const { x, y } = projectToSvg(
              driver.current_lat,
              driver.current_lng
            );
            const isSelected = driver.id === selectedDriverId;

            return (
              <g
                key={driver.id}
                transform={`translate(${x}, ${y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDriver(driver);
                }}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${driver.company_name} in ${driver.current_label}, ${driver.free_spots} vrije plekken`}
              >
                {isSelected && (
                  <circle
                    r="24"
                    fill="#F97316"
                    fillOpacity="0.22"
                    stroke="#F97316"
                    strokeOpacity="0.55"
                    strokeWidth="1.5"
                  />
                )}
                <rect
                  x="-23"
                  y="-14"
                  width="46"
                  height="28"
                  rx="14"
                  fill={isSelected ? "#F97316" : "#111B2E"}
                  stroke={isSelected ? "#F8FAFC" : "#10B981"}
                  strokeWidth="2"
                />
                <circle
                  cx="-11"
                  cy="0"
                  r="4"
                  fill={isSelected ? "#0B1220" : "#10B981"}
                />
                <text
                  x="6"
                  y="4"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#F8FAFC"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {driver.free_spots}p
                </text>
                <title>
                  {driver.company_name} · {driver.current_label}
                  {driver.destination_label
                    ? ` → ${driver.destination_label}`
                    : ""}{" "}
                  ({driver.free_spots}p, max {driver.max_weight_kg} kg)
                </title>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Preview mode indicator badge */}
      <div className="pointer-events-none absolute top-3 right-3 z-10 hidden sm:flex items-center gap-2 rounded-[10px] border border-[#263554] bg-[#0B1220]/90 px-3 py-1.5 text-[11px] text-[#94A3B8] backdrop-blur-sm">
        <Compass className="h-3.5 w-3.5 text-[#F97316]" />
        <span>
          Kaart-preview · Voeg{" "}
          <code className="text-[#F8FAFC]">NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN</code>{" "}
          toe voor live Mapbox-tegels
        </span>
      </div>

      {/* Zoom Controls */}
      <div className="absolute bottom-20 right-3 z-10 flex flex-col overflow-hidden rounded-[10px] border border-[#263554] bg-[#111B2E]/95 shadow-lg md:bottom-4 md:right-4">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.25).toFixed(2))))}
          aria-label="Inzoomen"
          className="flex h-10 w-10 items-center justify-center border-b border-[#263554] text-[#F8FAFC] hover:bg-[#1A2742]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
          aria-label="Uitzoomen"
          className="flex h-10 w-10 items-center justify-center border-b border-[#263554] text-[#F8FAFC] hover:bg-[#1A2742]"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          aria-label="Reset weergave"
          className="flex h-10 w-10 items-center justify-center text-[#94A3B8] hover:bg-[#1A2742] hover:text-[#F8FAFC]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type L from "leaflet";
import { getMapboxToken } from "@/components/lib/supabase-browser";
import type { LiveDriver, OpenDealer } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ROLE_LABELS } from "@/lib/roles";

export interface MapBounds {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

interface EuropeMapCanvasProps {
  drivers: LiveDriver[];
  selectedDriverId: string | null;
  onSelectDriver: (driver: LiveDriver | null) => void;
  dealers?: OpenDealer[];
  selectedDealerPinId?: string | null;
  onSelectDealer?: (dealer: OpenDealer | null) => void;
  onBoundsChange?: (bounds: MapBounds) => void;
}

const CARTO_TILE_URLS = {
  dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  light: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
} as const;

const MAPBOX_STYLES = { dark: "dark-v11", light: "light-v11" } as const;

const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';
const MAPBOX_ATTRIBUTION =
  '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>';

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function createTileLayer(leaflet: typeof L, theme: "dark" | "light") {
  const token = getMapboxToken();
  if (token) {
    return leaflet.tileLayer(
      `https://api.mapbox.com/styles/v1/mapbox/${MAPBOX_STYLES[theme]}/tiles/256/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(token)}`,
      { attribution: MAPBOX_ATTRIBUTION, tileSize: 256, maxZoom: 19 }
    );
  }
  return leaflet.tileLayer(CARTO_TILE_URLS[theme], {
    attribution: CARTO_ATTRIBUTION,
    subdomains: "abcd",
    maxZoom: 19,
  });
}

/**
 * Pixel-offset om pins op exact hetzelfde afgeronde 0,1°-punt netjes uit elkaar
 * te spreiden, ongeacht het zoomniveau.
 */
function spreadPixelOffset(index: number, count: number): { dx: number; dy: number } {
  if (count <= 1) return { dx: 0, dy: 0 };
  if (count === 2) {
    return { dx: index === 0 ? -36 : 36, dy: 0 };
  }
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
  const rx = Math.max(40, Math.min(84, count * 11));
  const ry = Math.max(24, Math.min(54, count * 7));
  return {
    dx: Math.round(rx * Math.cos(angle)),
    dy: Math.round(ry * Math.sin(angle)),
  };
}

export function EuropeMapCanvas({
  drivers,
  selectedDriverId,
  onSelectDriver,
  dealers = [],
  selectedDealerPinId = null,
  onSelectDealer,
  onBoundsChange,
}: EuropeMapCanvasProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof L | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Keep latest callbacks in refs so Leaflet never re-initializes or tears down markers during pan/zoom
  const onSelectDriverRef = useRef(onSelectDriver);
  const onSelectDealerRef = useRef(onSelectDealer);
  const onBoundsChangeRef = useRef(onBoundsChange);
  useEffect(() => {
    onSelectDriverRef.current = onSelectDriver;
  }, [onSelectDriver]);
  useEffect(() => {
    onSelectDealerRef.current = onSelectDealer;
  }, [onSelectDealer]);
  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);

  // Track which item we already panned to so refetches never snap the map back
  const lastPannedDriverIdRef = useRef<string | null>(null);
  const lastPannedDealerIdRef = useRef<string | null>(null);

  const selectedDriver = useMemo(
    () => drivers.find((d) => d.id === selectedDriverId) ?? null,
    [drivers, selectedDriverId]
  );

  const selectedDealer = useMemo(
    () => dealers.find((d) => d.pin_id === selectedDealerPinId) ?? null,
    [dealers, selectedDealerPinId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    (async () => {
      const leaflet = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      leafletRef.current = leaflet;

      const map = leaflet.map(containerRef.current, {
        center: [50.7, 7.6],
        zoom: 6,
        minZoom: 4,
        maxZoom: 15,
        zoomSnap: 0.5,
        zoomDelta: 0.5,
        wheelPxPerZoomLevel: 90,
        wheelDebounceTime: 50,
        scrollWheelZoom: true,
        dragging: true,
        inertia: true,
        inertiaDeceleration: 2400,
        touchZoom: true,
        zoomControl: false,
        worldCopyJump: true,
      });

      leaflet.control.zoom({ position: "bottomleft" }).addTo(map);

      const initialTheme =
        document.documentElement.dataset.theme === "light" ? "light" : "dark";

      const tileLayer = createTileLayer(leaflet, initialTheme).addTo(map);
      const routeLayer = leaflet.layerGroup().addTo(map);
      const markersLayer = leaflet.layerGroup().addTo(map);

      map.on("moveend", () => {
        if (!onBoundsChangeRef.current) return;
        const b = map.getBounds();
        onBoundsChangeRef.current({
          minLat: b.getSouth(),
          minLng: b.getWest(),
          maxLat: b.getNorth(),
          maxLng: b.getEast(),
        });
      });

      map.on("click", () => {
        onSelectDriverRef.current(null);
        onSelectDealerRef.current?.(null);
      });

      mapRef.current = map;
      tileLayerRef.current = tileLayer;
      routeLayerRef.current = routeLayer;
      markersLayerRef.current = markersLayer;

      requestAnimationFrame(() => map.invalidateSize());
      setMapReady(true);

      if (typeof ResizeObserver !== "undefined" && containerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize({ animate: false });
        });
        resizeObserver.observe(containerRef.current);
      }
    })();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
        routeLayerRef.current = null;
      }
    };
  }, []);

  // Swap tile layer live when theme switches
  useEffect(() => {
    const leaflet = leafletRef.current;
    const map = mapRef.current;
    if (!leaflet || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const nextLayer = createTileLayer(leaflet, theme).addTo(map);
    nextLayer.bringToBack();
    tileLayerRef.current = nextLayer;
  }, [theme]);

  // Render driver pills, dealer badges (spread if overlapping), and selected driver route line
  useEffect(() => {
    const leaflet = leafletRef.current;
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    const routeLayer = routeLayerRef.current;
    if (!leaflet || !map || !markersLayer || !routeLayer) return;

    markersLayer.clearLayers();
    routeLayer.clearLayers();

    const isLight = theme === "light";
    const accent = isLight ? "#EA580C" : "#F97316";
    const surfaceBg = isLight ? "#FFFFFF" : "#161618";
    const textPrimary = isLight ? "#18181B" : "#F4F4F5";
    const borderSubtle = isLight ? "#D4D4D8" : "#2A2A2F";
    const availableDot = isLight ? "#059669" : "#10B981";
    const selectedBorder = isLight ? "#18181B" : "#F4F4F5";
    const dealerBadgeBg = isLight ? "#18181B" : "#27272A";
    const dealerBadgeText = "#F4F4F5";
    const dealerBadgeBorder = isLight ? "#18181B" : "#3F3F46";

    if (
      selectedDriver &&
      selectedDriver.destination_lat != null &&
      selectedDriver.destination_lng != null
    ) {
      leaflet
        .polyline(
          [
            [selectedDriver.current_lat, selectedDriver.current_lng],
            [selectedDriver.destination_lat, selectedDriver.destination_lng],
          ],
          {
            color: accent,
            weight: 2.5,
            opacity: 0.85,
            dashArray: "6 6",
            interactive: false,
          }
        )
        .addTo(routeLayer);

      leaflet
        .circleMarker(
          [selectedDriver.destination_lat, selectedDriver.destination_lng],
          {
            radius: 5,
            color: accent,
            weight: 2,
            fillColor: surfaceBg,
            fillOpacity: 1,
          }
        )
        .bindTooltip(selectedDriver.destination_label ?? "Bestemming", {
          direction: "top",
          offset: [0, -6],
        })
        .addTo(routeLayer);
    }

    // 1. Transporter pill markers ("2 vrij")
    drivers.forEach((driver) => {
      const isSelected = driver.id === selectedDriverId;
      const html = `
        <div style="
          display:inline-flex;
          align-items:center;
          gap:5px;
          padding:4px 9px;
          border-radius:9999px;
          background:${isSelected ? accent : surfaceBg};
          color:${isSelected ? "#FFFFFF" : textPrimary};
          border:1.5px solid ${isSelected ? selectedBorder : borderSubtle};
          font-size:12px;
          font-weight:600;
          line-height:1.1;
          white-space:nowrap;
          font-variant-numeric:tabular-nums;
          cursor:pointer;
          transform:translate(-50%, -50%);
        ">
          <span style="
            width:6px;
            height:6px;
            border-radius:9999px;
            background:${isSelected ? "#FFFFFF" : availableDot};
            flex-shrink:0;
          "></span>
          <span>${driver.free_spots} vrij</span>
        </div>
      `;

      const icon = leaflet.divIcon({
        className: "eurodeck-pill-marker",
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = leaflet
        .marker([driver.current_lat, driver.current_lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : 10,
        })
        .addTo(markersLayer);

      marker.on("click", (ev) => {
        leaflet.DomEvent.stopPropagation(ev);
        onSelectDealerRef.current?.(null);
        onSelectDriverRef.current(driver);
      });
    });

    // 2. Open dealer markers (square-rounded badge with building icon + open_count)
    // Group by rounded coordinate so pins at the exact same 0.1° point fan out cleanly.
    const dealerBuckets = new Map<string, OpenDealer[]>();
    for (const d of dealers) {
      const key = `${d.pickup_lat.toFixed(1)},${d.pickup_lng.toFixed(1)}`;
      const list = dealerBuckets.get(key);
      if (list) {
        list.push(d);
      } else {
        dealerBuckets.set(key, [d]);
      }
    }

    dealerBuckets.forEach((bucket) => {
      const count = bucket.length;
      if (count > 1) {
        leaflet
          .circleMarker([bucket[0].pickup_lat, bucket[0].pickup_lng], {
            radius: 3,
            color: accent,
            weight: 1.5,
            fillColor: surfaceBg,
            fillOpacity: 1,
            interactive: false,
          })
          .addTo(markersLayer);
      }

      bucket.forEach((dealer, idx) => {
        const isSelected = dealer.pin_id === selectedDealerPinId;
        const { dx, dy } = spreadPixelOffset(idx, count);
        const label = dealer.open_count === 1 ? "1 rit" : `${dealer.open_count} ritten`;
        const title = escapeAttr(
          `${dealer.company_name ?? ROLE_LABELS.dealer} · ${dealer.pickup_city} (${label}) — Locatie bij benadering`
        );
        const iconColor = isSelected ? "#FFFFFF" : accent;

        const html = `
          <div title="${title}" style="
            display:inline-flex;
            align-items:center;
            gap:5px;
            padding:5px 8px;
            border-radius:7px;
            background:${isSelected ? accent : dealerBadgeBg};
            color:${isSelected ? "#FFFFFF" : dealerBadgeText};
            border:1.5px solid ${isSelected ? selectedBorder : dealerBadgeBorder};
            font-size:12px;
            font-weight:600;
            line-height:1.1;
            white-space:nowrap;
            font-variant-numeric:tabular-nums;
            cursor:pointer;
            transform:translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px));
          ">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${iconColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">
              <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/>
              <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/>
              <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>
              <path d="M10 6h4"/>
              <path d="M10 10h4"/>
              <path d="M10 14h4"/>
              <path d="M10 18h4"/>
            </svg>
            <span>${label}</span>
          </div>
        `;

        const icon = leaflet.divIcon({
          className: "eurodeck-dealer-marker",
          html,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = leaflet
          .marker([dealer.pickup_lat, dealer.pickup_lng], {
            icon,
            zIndexOffset: isSelected ? 1100 : 100,
          })
          .addTo(markersLayer);

        marker.on("click", (ev) => {
          leaflet.DomEvent.stopPropagation(ev);
          onSelectDriverRef.current(null);
          onSelectDealerRef.current?.(dealer);
        });
      });
    });
  }, [
    drivers,
    selectedDriver,
    selectedDriverId,
    dealers,
    selectedDealerPinId,
    theme,
    mapReady,
  ]);

  // Pan/fit ONLY when a DIFFERENT driver is newly selected (never on bounds refetch!)
  useEffect(() => {
    const map = mapRef.current;
    if (!selectedDriverId) {
      lastPannedDriverIdRef.current = null;
      return;
    }
    if (!map || !selectedDriver) return;
    if (lastPannedDriverIdRef.current === selectedDriverId) return;

    lastPannedDriverIdRef.current = selectedDriverId;

    if (
      selectedDriver.destination_lat != null &&
      selectedDriver.destination_lng != null
    ) {
      map.fitBounds(
        [
          [selectedDriver.current_lat, selectedDriver.current_lng],
          [selectedDriver.destination_lat, selectedDriver.destination_lng],
        ],
        { padding: [80, 80], maxZoom: 7, animate: true, duration: 0.35 }
      );
    } else {
      map.panTo([selectedDriver.current_lat, selectedDriver.current_lng], {
        animate: true,
        duration: 0.35,
      });
    }
  }, [selectedDriverId, selectedDriver]);

  // Pan ONLY when a DIFFERENT dealer pin is newly selected
  useEffect(() => {
    const map = mapRef.current;
    if (!selectedDealerPinId) {
      lastPannedDealerIdRef.current = null;
      return;
    }
    if (!map || !selectedDealer) return;
    if (lastPannedDealerIdRef.current === selectedDealerPinId) return;

    lastPannedDealerIdRef.current = selectedDealerPinId;
    map.panTo([selectedDealer.pickup_lat, selectedDealer.pickup_lng], {
      animate: true,
      duration: 0.35,
    });
  }, [selectedDealerPinId, selectedDealer]);

  return (
    <div
      ref={containerRef}
      className="relative z-0 h-full w-full touch-none bg-[var(--bg-canvas)]"
      aria-label="Interactieve Europa-kaart"
    />
  );
}

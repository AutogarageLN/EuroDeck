"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type L from "leaflet";
import { getMapboxToken } from "@/components/lib/supabase-browser";
import type { LiveDriver } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";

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

export function EuropeMapCanvas({
  drivers,
  selectedDriverId,
  onSelectDriver,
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
  const onBoundsChangeRef = useRef(onBoundsChange);
  useEffect(() => {
    onSelectDriverRef.current = onSelectDriver;
  }, [onSelectDriver]);
  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);

  // Track which driver ID we already panned to so refetches after panning NEVER snap the map back
  const lastPannedDriverIdRef = useRef<string | null>(null);

  const selectedDriver = useMemo(
    () => drivers.find((d) => d.id === selectedDriverId) ?? null,
    [drivers, selectedDriverId]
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
      });

      mapRef.current = map;
      tileLayerRef.current = tileLayer;
      routeLayerRef.current = routeLayer;
      markersLayerRef.current = markersLayer;

      requestAnimationFrame(() => map.invalidateSize());
      // Leaflet loads async: re-run the marker effect once the map exists,
      // otherwise markers stay empty when drivers were already set (demo data).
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

  // Render matte pill markers ("2 vrij") & static route line for selected driver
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
          zIndexOffset: isSelected ? 1000 : 0,
        })
        .addTo(markersLayer);

      marker.on("click", (ev) => {
        leaflet.DomEvent.stopPropagation(ev);
        onSelectDriverRef.current(driver);
      });
    });
  }, [drivers, selectedDriver, selectedDriverId, theme, mapReady]);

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

  return (
    <div
      ref={containerRef}
      className="relative z-0 h-full w-full touch-none bg-[var(--bg-canvas)]"
      aria-label="Interactieve Europa-kaart met beschikbare autotransporteurs"
    />
  );
}

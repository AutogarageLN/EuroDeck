"use client";

import { useEffect, useMemo, useRef } from "react";
import type L from "leaflet";
import type { LiveDriver } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";
import { getMapboxToken } from "@/components/lib/supabase-browser";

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

// CARTO basemaps now return "API KEY REQUIRED" watermark tiles without a key,
// so we use Mapbox raster tiles whenever NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN is set.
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

  const selectedDriver = useMemo(
    () => drivers.find((d) => d.id === selectedDriverId) ?? null,
    [drivers, selectedDriverId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;

    (async () => {
      const leaflet = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      leafletRef.current = leaflet;

      const map = leaflet.map(containerRef.current, {
        center: [50.7, 7.6],
        zoom: 6,
        minZoom: 4,
        maxZoom: 15,
        zoomControl: false,
      });

      leaflet.control.zoom({ position: "bottomright" }).addTo(map);

      const initialTheme =
        document.documentElement.dataset.theme === "light" ? "light" : "dark";

      const tileLayer = createTileLayer(leaflet, initialTheme).addTo(map);

      const routeLayer = leaflet.layerGroup().addTo(map);
      const markersLayer = leaflet.layerGroup().addTo(map);

      map.on("moveend", () => {
        if (!onBoundsChange) return;
        const b = map.getBounds();
        onBoundsChange({
          minLat: b.getSouth(),
          minLng: b.getWest(),
          maxLat: b.getNorth(),
          maxLng: b.getEast(),
        });
      });

      mapRef.current = map;
      tileLayerRef.current = tileLayer;
      routeLayerRef.current = routeLayer;
      markersLayerRef.current = markersLayer;

      // Trigger size sync after mount
      requestAnimationFrame(() => map.invalidateSize());
    })();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
        routeLayerRef.current = null;
      }
    };
  }, [onBoundsChange]);

  // Swap CartoDB tile layer live when theme switches (Dark Matter <-> Positron)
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

    // Draw clean route line (van -> naar) for selected driver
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

    // Matte Airbnb/Motive-style pill markers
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

      marker.on("click", () => {
        onSelectDriver(driver);
      });
    });
  }, [drivers, selectedDriver, selectedDriverId, theme, onSelectDriver]);

  // Smoothly pan to selected driver without aggressive animations
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedDriver) return;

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
  }, [selectedDriver]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full bg-[var(--bg-canvas)]"
      aria-label="Interactieve Europa-kaart met beschikbare autotransporteurs"
    />
  );
}

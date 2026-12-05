import React, { useEffect, useRef } from "react";

declare global {
  interface Window {
    L: any;
  }
}

export interface KyzylordaReportMapItem {
  id: number;
  tracking_code: string;
  title: string;
  layer_slug: string;
  layer_name_kk: string;
  category_name_kk: string;
  category_color: string;
  area_name_kk?: string;
  approx_location?: string;
  latitude: number;
  longitude: number;
  is_aggregated_area: boolean;
  area_radius_m: number;
  status: string;
  verification_status: string;
  data_source: string;
  lighting_status?: string;
}

export interface HotspotArea {
  area_id: number;
  neighborhood: string;
  latitude: number;
  longitude: number;
  verified_count: number;
}

interface Props {
  reports: KyzylordaReportMapItem[];
  hotspots: HotspotArea[];
  nightMode: boolean;
  onSelectReport: (report: KyzylordaReportMapItem) => void;
}

export function KyzylordaAdminMap({ reports, hotspots, nightMode, onSelectReport }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const tileRef = useRef<any>(null);

  useEffect(() => {
    const L = window.L;
    if (!L || !containerRef.current || mapRef.current) return;

    const bounds = L.latLngBounds([44.71, 65.30], [44.99, 65.68]);
    const map = L.map(containerRef.current, {
      center: [44.8488, 65.4823],
      zoom: 13,
      minZoom: 11,
      maxZoom: 18,
      maxBounds: bounds,
      maxBoundsViscosity: 0.85,
    });

    tileRef.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const pane = containerRef.current.querySelector(".leaflet-tile-pane") as HTMLElement | null;
    if (pane) {
      pane.style.filter = nightMode
        ? "brightness(0.62) invert(1) contrast(1.15) hue-rotate(195deg) saturate(0.45)"
        : "none";
    }
  }, [nightMode]);

  useEffect(() => {
    const L = window.L;
    if (!L || !layerGroupRef.current) return;
    layerGroupRef.current.clearLayers();

    // Hotspot rings (areas with >= 2 verified unresolved reports)
    hotspots.forEach((h) => {
      L.circle([h.latitude, h.longitude], {
        radius: 550,
        color: "#B94B4B",
        weight: 2,
        dashArray: "6, 4",
        fillColor: "#B94B4B",
        fillOpacity: 0.09,
      })
        .bindTooltip(`Шоғырлану аумағы: ${h.neighborhood} (${h.verified_count} расталған)`)
        .addTo(layerGroupRef.current);
    });

    reports.forEach((r) => {
      const isUnknown = r.lighting_status === "unknown" || r.data_source === "Белгісіз ақпарат";
      const color = isUnknown ? "#64748B" : r.category_color || "#14283F";

      if (r.is_aggregated_area) {
        L.circle([r.latitude, r.longitude], {
          radius: r.area_radius_m || 280,
          color,
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.14,
        }).addTo(layerGroupRef.current);
      }

      const symbol =
        r.layer_slug === "lighting"
          ? r.lighting_status === "working"
            ? "✓"
            : r.lighting_status === "unknown"
            ? "?"
            : "☀"
          : r.layer_slug === "incidents"
          ? "!"
          : r.layer_slug === "road_safety"
          ? "▲"
          : "◉";

      const icon = L.divIcon({
        className: "",
        html: `<div class="zmt-pin" style="background:${color}"><span>${symbol}</span><span>${r.tracking_code}</span></div>`,
        iconSize: [null, null],
        iconAnchor: [32, 12],
      });

      const marker = L.marker([r.latitude, r.longitude], { icon }).addTo(layerGroupRef.current);
      marker.bindTooltip(`${r.area_name_kk || "Қызылорда"} • ${r.category_name_kk} (${r.verification_status})`);
      marker.on("click", () => onSelectReport(r));
    });
  }, [reports, hotspots, onSelectReport]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: 410,
        borderRadius: 8,
        border: "1px solid #DCE2E8",
        overflow: "hidden",
      }}
    />
  );
}

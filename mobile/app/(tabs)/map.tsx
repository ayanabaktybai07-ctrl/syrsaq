import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { LeafletMapView } from "../../src/components/LeafletMapView";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../../src/api/client";
import { BrandHeader } from "../../src/components/BrandHeader";
import { StatusBadge } from "../../src/components/UI";
import { useAppStore } from "../../src/store/useAppStore";
import { darkColors, lightColors } from "../../src/theme/colors";

interface LayerItem {
  id: number;
  slug: string;
  name_kk: string;
  color: string;
  report_count: number;
}

interface CityArea {
  id: number;
  name_kk: string;
  center_lat: number;
  center_lng: number;
  report_count?: number;
}

interface SafetyReport {
  id: number;
  tracking_code: string;
  layer_slug: string;
  layer_name_kk: string;
  category_slug: string;
  category_name_kk: string;
  category_color: string;
  category_icon: string;
  area_id?: number;
  area_name_kk?: string;
  title: string;
  description: string;
  approx_location?: string;
  latitude: number;
  longitude: number;
  is_aggregated_area: boolean;
  area_radius_m: number;
  status: string;
  verification_status: string;
  data_source: string;
  recommendation_kk?: string;
  lighting_status?: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

const KYZYLORDA_LAT = 44.8488;
const KYZYLORDA_LNG = 65.4823;

const LEGEND_ITEMS = [
  { color: "#D4A017", symbol: "☀", label: "Жарықтандыру жеткіліксіз / өшірулі" },
  { color: "#37846A", symbol: "✓", label: "Расталған жұмыс істейтін жарық" },
  { color: "#B94B4B", symbol: "!", label: "Расталған / жалпыланған оқиға аумағы" },
  { color: "#D97736", symbol: "▲", label: "Жол қауіпсіздігі мәселесі" },
  { color: "#6B5B95", symbol: "◉", label: "Қоғамдық қауіпсіздік хабарламасы" },
  { color: "#64748B", symbol: "?", label: "Тексерілмеген немесе дерегі белгісіз" },
];

export default function KyzylordaMapScreen() {
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const colors = theme === "dark" ? darkColors : lightColors;

  const [activeLayers, setActiveLayers] = useState<string[]>([
    "lighting",
    "incidents",
    "road_safety",
    "public_safety",
  ]);
  const [nightMode, setNightMode] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [showLegend, setShowLegend] = useState(false);
  const [selectedReport, setSelectedReport] = useState<SafetyReport | null>(null);

  const { data: layers } = useQuery({
    queryKey: ["kyzylorda-layers"],
    queryFn: () => apiRequest<LayerItem[]>("/map/layers"),
  });

  const { data: areas } = useQuery({
    queryKey: ["kyzylorda-areas"],
    queryFn: () => apiRequest<CityArea[]>("/map/areas"),
  });

  const toggleLayer = (slug: string) => {
    setActiveLayers((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const queryParams = useMemo(() => {
    const p = new URLSearchParams();
    if (nightMode) {
      p.append("layers", "lighting,road_safety");
      p.append("night_mode", "true");
    } else if (activeLayers.length > 0) {
      p.append("layers", activeLayers.join(","));
    } else {
      p.append("layers", "__none__");
    }
    if (selectedAreaId) p.append("area_id", String(selectedAreaId));
    if (verifiedOnly) p.append("include_unverified", "false");
    if (search.trim()) p.append("search", search.trim());
    return p.toString();
  }, [activeLayers, nightMode, selectedAreaId, verifiedOnly, search]);

  const { data: reports, isLoading } = useQuery({
    queryKey: ["kyzylorda-map-reports", queryParams],
    queryFn: () => apiRequest<SafetyReport[]>(`/map/reports?${queryParams}`),
  });

  const selectedArea = areas?.find((a) => a.id === selectedAreaId);

  const leafletHtml = useMemo(() => {
    const centerLat = selectedArea ? selectedArea.center_lat : KYZYLORDA_LAT;
    const centerLng = selectedArea ? selectedArea.center_lng : KYZYLORDA_LNG;
    const zoom = selectedArea ? 15 : 13;
    const markersJson = JSON.stringify(reports || []);
    const tileUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${nightMode ? "#0F1923" : "#EAEFF4"}; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
          ${nightMode ? ".leaflet-tile-pane { filter: brightness(0.62) invert(1) contrast(1.15) hue-rotate(195deg) saturate(0.45); }" : ""}
          .gis-pin {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 3px 7px;
            border-radius: 5px;
            border: 1.5px solid #FFFFFF;
            color: #FFFFFF;
            font-size: 10px;
            font-weight: 700;
            white-space: nowrap;
            box-shadow: 0 2px 6px rgba(0,0,0,0.28);
          }
          .gis-pin-unknown {
            border-style: dashed;
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          const kyzylordaBounds = L.latLngBounds([44.71, 65.30], [44.99, 65.68]);
          const map = L.map('map', {
            center: [${centerLat}, ${centerLng}],
            zoom: ${zoom},
            minZoom: 11,
            maxZoom: 18,
            maxBounds: kyzylordaBounds,
            maxBoundsViscosity: 0.85,
            zoomControl: true
          });

          L.tileLayer('${tileUrl}', {
            attribution: '© OpenStreetMap'
          }).addTo(map);

          function getSymbol(item) {
            if (item.verification_status !== 'Расталды' && item.lighting_status === 'unknown') return '?';
            if (item.layer_slug === 'lighting') {
              if (item.lighting_status === 'working') return '✓';
              if (item.lighting_status === 'unknown') return '?';
              return '☀';
            }
            if (item.layer_slug === 'incidents') return '!';
            if (item.layer_slug === 'road_safety') return '▲';
            return '◉';
          }

          function getShortLabel(item) {
            if (item.layer_slug === 'lighting') {
              if (item.lighting_status === 'working') return 'Жарық бар';
              if (item.lighting_status === 'unknown') return 'Дерек жоқ';
              if (item.lighting_status === 'insufficient') return 'Әлсіз жарық';
              return 'Жарық жоқ';
            }
            if (item.layer_slug === 'incidents') return 'Оқиға аумағы';
            if (item.layer_slug === 'road_safety') return 'Жол қаупі';
            return 'Қоғамдық';
          }

          const items = ${markersJson};
          const nightMode = ${nightMode ? "true" : "false"};

          items.forEach(item => {
            const isUnknown = item.lighting_status === 'unknown' || item.data_source === 'Белгісіз ақпарат';
            const color = isUnknown ? '#64748B' : (item.category_color || '#14283F');

            // Aggregated zone for sensitive incidents or night lighting highlight
            if (item.is_aggregated_area) {
              L.circle([item.latitude, item.longitude], {
                radius: item.area_radius_m || 280,
                color: color,
                weight: 1.5,
                dashArray: '5, 5',
                fillColor: color,
                fillOpacity: 0.16
              }).addTo(map).on('click', () => {
                window.ReactNativeWebView.postMessage(JSON.stringify(item));
              });
            } else if (nightMode && item.layer_slug === 'lighting' && (item.lighting_status === 'not_working' || item.lighting_status === 'insufficient')) {
              L.circle([item.latitude, item.longitude], {
                radius: 170,
                color: '#D4A017',
                weight: 1.5,
                fillColor: '#D4A017',
                fillOpacity: 0.24
              }).addTo(map);
            }

            const icon = L.divIcon({
              className: '',
              html: '<div class="gis-pin ' + (isUnknown ? 'gis-pin-unknown' : '') + '" style="background:' + color + '"><span>' + getSymbol(item) + '</span><span>' + getShortLabel(item) + '</span></div>',
              iconSize: [null, null],
              iconAnchor: [38, 12]
            });

            const marker = L.marker([item.latitude, item.longitude], { icon }).addTo(map);
            marker.on('click', () => {
              window.ReactNativeWebView.postMessage(JSON.stringify(item));
            });
          });
        </script>
      </body>
      </html>
    `;
  }, [reports, nightMode, selectedArea]);

  const verificationColor = (v: string) => {
    if (v === "Расталды") return colors.success;
    if (v === "Қабылданбады") return colors.danger;
    return colors.warning;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <BrandHeader
        title="Қызылорда қауіпсіздік картасы"
        subtitle="Қалалық GIS мониторинг • OpenStreetMap"
        rightSlot={
          <TouchableOpacity
            style={[
              styles.nightToggle,
              {
                backgroundColor: nightMode ? colors.warning : colors.navySecondary,
                borderColor: nightMode ? colors.warning : "#38526E",
              },
            ]}
            onPress={() => setNightMode((prev) => !prev)}
          >
            <Ionicons name={nightMode ? "moon" : "moon-outline"} size={14} color="#FFFFFF" />
            <Text style={styles.nightToggleText}>Түнгі режим</Text>
          </TouchableOpacity>
        }
      />

      {/* GIS Control Bar */}
      <View style={[styles.controlsWrap, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {/* Search + Legend + Verified Filter */}
        <View style={styles.topControlRow}>
          <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search" size={16} color={colors.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Аудан немесе көше бойынша іздеу..."
              placeholderTextColor={colors.textSecondary}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
          <TouchableOpacity
            style={[
              styles.toolBtn,
              {
                backgroundColor: verifiedOnly ? colors.navy : colors.surface,
                borderColor: colors.border,
              },
            ]}
            onPress={() => setVerifiedOnly((v) => !v)}
          >
            <Ionicons
              name="checkmark-done-outline"
              size={15}
              color={verifiedOnly ? "#FFFFFF" : colors.text}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toolBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setShowLegend(true)}
          >
            <Ionicons name="list-outline" size={16} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* 4 Selectable Map Layers */}
        {!nightMode ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowScroll}>
            {(layers || []).map((layer) => {
              const active = activeLayers.includes(layer.slug);
              return (
                <TouchableOpacity
                  key={layer.slug}
                  style={[
                    styles.layerBtn,
                    {
                      backgroundColor: active ? colors.navy : colors.surface,
                      borderColor: active ? colors.navy : colors.border,
                    },
                  ]}
                  onPress={() => toggleLayer(layer.slug)}
                >
                  <View style={[styles.layerDot, { backgroundColor: layer.color }]} />
                  <Text
                    style={{
                      color: active ? "#FFFFFF" : colors.text,
                      fontSize: 11.5,
                      fontWeight: "600",
                    }}
                  >
                    {layer.name_kk}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : (
          <View style={[styles.nightBanner, { backgroundColor: "#18232F", borderColor: colors.warning }]}>
            <Ionicons name="moon" size={15} color={colors.warning} />
            <Text style={styles.nightBannerText}>
              Түнгі қауіпсіздік режимі: жарық жетіспейтін және өшірулі учаскелер бөліп көрсетілген. Деректің болмауы аумақтың қауіпті екенін білдірмейді.
            </Text>
          </View>
        )}

        {/* Kyzylorda Neighborhood Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowScroll}>
          <TouchableOpacity
            style={[
              styles.areaChip,
              {
                borderColor: selectedAreaId === null ? colors.teal : colors.border,
                backgroundColor: selectedAreaId === null ? `${colors.teal}18` : "transparent",
              },
            ]}
            onPress={() => setSelectedAreaId(null)}
          >
            <Text
              style={{
                color: selectedAreaId === null ? colors.teal : colors.textSecondary,
                fontSize: 11,
                fontWeight: "700",
              }}
            >
              Бүкіл Қызылорда
            </Text>
          </TouchableOpacity>
          {(areas || []).map((a) => (
            <TouchableOpacity
              key={a.id}
              style={[
                styles.areaChip,
                {
                  borderColor: selectedAreaId === a.id ? colors.teal : colors.border,
                  backgroundColor: selectedAreaId === a.id ? `${colors.teal}18` : "transparent",
                },
              ]}
              onPress={() => setSelectedAreaId(a.id)}
            >
              <Text
                style={{
                  color: selectedAreaId === a.id ? colors.teal : colors.textSecondary,
                  fontSize: 11,
                  fontWeight: "600",
                }}
              >
                {a.name_kk}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Informational Disclaimer */}
      <View style={[styles.disclaimerBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Ionicons name="information-circle-outline" size={14} color={colors.info} />
        <Text style={[styles.disclaimerText, { color: colors.textSecondary }]}>
          Ақпараттық-мониторингтік карта. Шұғыл жағдайда 102 немесе 112 нөміріне хабарласыңыз.
        </Text>
      </View>

      {/* Interactive Kyzylorda Map */}
      <View style={styles.mapWrap}>
        {isLoading ? (
          <ActivityIndicator size="large" color={colors.teal} style={{ marginTop: 48 }} />
        ) : (
          <LeafletMapView
            html={leafletHtml}
            onMessage={(raw) => {
              try {
                setSelectedReport(JSON.parse(raw) as SafetyReport);
              } catch {
                // ignore
              }
            }}
          />
        )}

        <TouchableOpacity
          style={[styles.reportFab, { backgroundColor: colors.navy, borderColor: colors.teal }]}
          onPress={() => router.push("/report-new")}
        >
          <Ionicons name={nightMode ? "bulb-outline" : "add"} size={18} color="#FFFFFF" />
          <Text style={styles.reportFabText}>
            {nightMode ? "Жарық туралы хабарлау" : "Мәселе хабарлау"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Info Drawer for Selected Marker */}
      <Modal visible={!!selectedReport} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.sheet, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
            {selectedReport && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.sheetHeader}>
                  <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", flex: 1 }}>
                    <StatusBadge label={selectedReport.layer_name_kk} color={colors.navy} subtle={false} />
                    <StatusBadge
                      label={selectedReport.verification_status}
                      color={verificationColor(selectedReport.verification_status)}
                    />
                  </View>
                  <TouchableOpacity onPress={() => setSelectedReport(null)} style={{ padding: 4 }}>
                    <Ionicons name="close" size={22} color={colors.text} />
                  </TouchableOpacity>
                </View>

                <Text style={[styles.sheetTitle, { color: colors.text }]}>{selectedReport.title}</Text>
                <Text style={[styles.sheetCat, { color: selectedReport.category_color }]}>
                  {selectedReport.category_name_kk}
                </Text>

                <Text style={[styles.sheetDesc, { color: colors.text }]}>{selectedReport.description}</Text>

                <View style={[styles.infoGrid, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <InfoRow label="Аудан / Орын" value={`${selectedReport.area_name_kk || "Қызылорда"} — ${selectedReport.approx_location || "Нақтылануда"}`} colors={colors} />
                  <InfoRow label="Дереккөз" value={selectedReport.data_source} colors={colors} />
                  <InfoRow label="Мәртебесі" value={selectedReport.status} colors={colors} />
                  <InfoRow label="Тіркеу коды" value={selectedReport.tracking_code} colors={colors} />
                  <InfoRow
                    label="Хабарланған күні"
                    value={new Date(selectedReport.created_at).toLocaleDateString("kk-KZ")}
                    colors={colors}
                  />
                  <InfoRow
                    label="Соңғы жаңарту"
                    value={new Date(selectedReport.updated_at).toLocaleDateString("kk-KZ")}
                    colors={colors}
                  />
                </View>

                {selectedReport.recommendation_kk ? (
                  <View style={[styles.recBox, { borderColor: colors.teal, backgroundColor: `${colors.teal}10` }]}>
                    <Text style={{ color: colors.teal, fontSize: 12, fontWeight: "700", marginBottom: 3 }}>
                      Қауіпсіздік ұсынысы
                    </Text>
                    <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19 }}>
                      {selectedReport.recommendation_kk}
                    </Text>
                  </View>
                ) : null}

                {selectedReport.is_demo && (
                  <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 10 }}>
                    * Бұл InnoFest демонстрациясына арналған Қызылорда үлгі дерегі.
                  </Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Map Legend Modal */}
      <Modal visible={showLegend} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.sheet, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text, marginBottom: 0 }]}>Карта шартты белгілері</Text>
              <TouchableOpacity onPress={() => setShowLegend(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 10, marginTop: 12 }}>
              {LEGEND_ITEMS.map((item) => (
                <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={[styles.legendIcon, { backgroundColor: item.color }]}>
                    <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>{item.symbol}</Text>
                  </View>
                  <Text style={{ color: colors.text, fontSize: 13, flex: 1 }}>{item.label}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.recBox, { borderColor: colors.border, backgroundColor: colors.surface, marginTop: 14 }]}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: "700", marginBottom: 4 }}>
                Дерек сенімділігінің 4 деңгейі:
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 18 }}>
                1. Ресми дерек • 2. Расталған азаматтық хабарлама • 3. Тексерілмеген хабарлама • 4. Белгісіз ақпарат
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, colors }: { label: string; value: string; colors: any }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 4 }}>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{label}:</Text>
      <Text style={{ color: colors.text, fontSize: 12, fontWeight: "600", flex: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  nightToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  nightToggleText: { color: "#FFFFFF", fontSize: 11.5, fontWeight: "700" },
  controlsWrap: { padding: 10, borderBottomWidth: 1, gap: 8 },
  topControlRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 13 },
  toolBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  rowScroll: { gap: 6 },
  layerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  layerDot: { width: 8, height: 8, borderRadius: 4 },
  nightBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  nightBannerText: { color: "#E2E8F0", fontSize: 11, flex: 1, lineHeight: 15 },
  areaChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 5,
    borderWidth: 1,
  },
  disclaimerBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderBottomWidth: 1,
  },
  disclaimerText: { fontSize: 10.5, flex: 1 },
  mapWrap: { flex: 1, position: "relative" },
  reportFab: {
    position: "absolute",
    right: 14,
    bottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 8,
    borderWidth: 1,
    elevation: 4,
  },
  reportFabText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 25, 35, 0.55)", justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderTopWidth: 1,
    padding: 18,
    maxHeight: "82%",
  },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sheetTitle: { fontSize: 16.5, fontWeight: "700", marginBottom: 4 },
  sheetCat: { fontSize: 12.5, fontWeight: "700", marginBottom: 10 },
  sheetDesc: { fontSize: 13.5, lineHeight: 20, marginBottom: 12 },
  infoGrid: { padding: 12, borderRadius: 8, borderWidth: 1, marginBottom: 12 },
  recBox: { padding: 12, borderRadius: 8, borderWidth: 1 },
  legendIcon: { width: 26, height: 26, borderRadius: 5, alignItems: "center", justifyContent: "center" },
});

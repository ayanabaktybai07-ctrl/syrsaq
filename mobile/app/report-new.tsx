import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { LeafletMapView } from "../src/components/LeafletMapView";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../src/api/client";
import { useAppStore } from "../src/store/useAppStore";
import { darkColors, lightColors } from "../src/theme/colors";

interface CategoryItem {
  id: number;
  slug: string;
  name_kk: string;
  color: string;
}

interface LayerItem {
  id: number;
  slug: string;
  name_kk: string;
  color: string;
  categories: CategoryItem[];
}

interface CityArea {
  id: number;
  name_kk: string;
  center_lat: number;
  center_lng: number;
}

const QUICK_TEMPLATES = [
  "Бұл көшеде түнде жарық жоқ.",
  "Көше шамдары бірнеше күннен бері жұмыс істемейді.",
  "Бұл жерде жаяу жүргіншілер өткелі нашар көрінеді.",
  "Осы аумақта жол-көлік оқиғасы туралы хабарланды.",
];

const LIGHTING_STATES = [
  { key: "not_working", label: "Жұмыс істемейді" },
  { key: "insufficient", label: "Жарық жеткіліксіз" },
  { key: "working", label: "Қалыпты жұмыс істейді" },
  { key: "unknown", label: "Дерек белгісіз" },
];

export default function NewCitySafetyReportScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useAppStore((s) => s.theme);
  const colors = theme === "dark" ? darkColors : lightColors;

  const { data: layers } = useQuery({
    queryKey: ["kyzylorda-layers"],
    queryFn: () => apiRequest<LayerItem[]>("/map/layers"),
  });

  const { data: areas } = useQuery({
    queryKey: ["kyzylorda-areas"],
    queryFn: () => apiRequest<CityArea[]>("/map/areas"),
  });

  const [layerSlug, setLayerSlug] = useState<string>("lighting");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [lightingStatus, setLightingStatus] = useState<string>("not_working");
  const [areaId, setAreaId] = useState<number | null>(null);
  const [approxLocation, setApproxLocation] = useState("");
  const [description, setDescription] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 44.8488,
    lng: 65.4823,
  });
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [contactInfo, setContactInfo] = useState("");
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const currentLayer = layers?.find((l) => l.slug === layerSlug);

  useEffect(() => {
    if (currentLayer && currentLayer.categories.length > 0) {
      setCategoryId(currentLayer.categories[0].id);
    }
  }, [layerSlug, layers]);

  const selectArea = (area: CityArea) => {
    setAreaId(area.id);
    setCoords({ lat: area.center_lat, lng: area.center_lng });
  };

  const detectKyzylordaGPS = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Рұқсат қажет", "Геолокацияға рұқсат берілмеген.");
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = loc.coords;
      if (latitude < 44.72 || latitude > 44.98 || longitude < 65.32 || longitude > 65.66) {
        Alert.alert(
          "Қызылорда аумағынан тыс",
          "Сіздің ағымдағы GPS координаттарыңыз Қызылорда қаласынан тыс. Картадан қала ішіндегі нүктені таңдаңыз."
        );
        return;
      }
      setCoords({ lat: latitude, lng: longitude });
      Alert.alert("Анықталды", "Қызылорда ішіндегі координаттарыңыз орнатылды.");
    } catch {
      Alert.alert("Қате", "GPS координатын алу мүмкін болмады.");
    }
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!res.canceled && res.assets.length > 0) {
      setPhoto(res.assets[0]);
    }
  };

  const pickerMapHtml = useMemo(() => {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }</style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          const bounds = L.latLngBounds([44.72, 65.32], [44.98, 65.66]);
          const map = L.map('map', { center: [${coords.lat}, ${coords.lng}], zoom: 14, minZoom: 11, maxZoom: 18, maxBounds: bounds });
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OSM' }).addTo(map);
          let marker = L.marker([${coords.lat}, ${coords.lng}]).addTo(map);
          map.on('click', (e) => {
            marker.setLatLng(e.latlng);
            window.ReactNativeWebView.postMessage(JSON.stringify({ lat: e.latlng.lat, lng: e.latlng.lng }));
          });
        </script>
      </body>
      </html>
    `;
  }, [coords.lat, coords.lng]);

  const handleSubmit = async () => {
    if (!categoryId || description.trim().length < 8) {
      Alert.alert("Толықтырыңыз", "Мәселе санатын таңдап, кемінде 8 таңбадан тұратын сипаттама жазыңыз.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiRequest<{ id: number; tracking_code: string }>("/map/reports", {
        method: "POST",
        body: JSON.stringify({
          category_id: categoryId,
          area_id: areaId,
          description: description.trim(),
          approx_location: approxLocation.trim() || null,
          latitude: coords.lat,
          longitude: coords.lng,
          is_anonymous: isAnonymous,
          contact_info: isAnonymous ? null : contactInfo.trim() || null,
          lighting:
            layerSlug === "lighting"
              ? { lighting_status: lightingStatus, street_segment: approxLocation.trim() || null, reported_at_night: true }
              : null,
        }),
      });

      if (photo) {
        const fd = new FormData();
        fd.append("file", {
          uri: photo.uri,
          name: photo.fileName || "photo.jpg",
          type: photo.mimeType || "image/jpeg",
        } as any);
        await apiRequest(`/map/reports/${created.id}/photo`, { method: "POST", body: fd });
      }

      queryClient.invalidateQueries({ queryKey: ["kyzylorda-map-reports"] });
      queryClient.invalidateQueries({ queryKey: ["kyzylorda-layers"] });
      queryClient.invalidateQueries({ queryKey: ["kyzylorda-my-reports"] });

      Alert.alert(
        "Өтініш тіркелді",
        `Қала қауіпсіздігі бойынша хабарламаңыз қабылданды.\nТіркеу нөмірі: ${created.tracking_code}\n\nМәртебесі: Жаңа (модерация күтуде).`,
        [{ text: "Жақсы", onPress: () => router.back() }]
      );
    } catch (e: any) {
      Alert.alert("Қате", e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      {/* Emergency Strip */}
      <View
        style={[
          styles.emergencyBar,
          { backgroundColor: colors.card, borderColor: colors.border, borderLeftColor: colors.danger },
        ]}
      >
        <Ionicons name="call-outline" size={18} color={colors.danger} />
        <Text style={{ flex: 1, color: colors.text, fontSize: 12, lineHeight: 17 }}>
          Шұғыл қауіп жағдайында дереу <Text style={{ fontWeight: "700" }}>102</Text> (Полиция) немесе{" "}
          <Text style={{ fontWeight: "700" }}>112</Text> (ТЖМ) нөміріне хабарласыңыз.
        </Text>
      </View>

      {/* Step 1: Layer & Category */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>1. МӘСЕЛЕ БАҒЫТЫ ЖӘНЕ САНАТЫ</Text>
        <View style={styles.chipWrap}>
          {(layers || []).map((l) => (
            <TouchableOpacity
              key={l.slug}
              style={[
                styles.selectBtn,
                {
                  backgroundColor: layerSlug === l.slug ? colors.navy : colors.surface,
                  borderColor: layerSlug === l.slug ? colors.navy : colors.border,
                },
              ]}
              onPress={() => setLayerSlug(l.slug)}
            >
              <Text style={{ color: layerSlug === l.slug ? "#FFF" : colors.text, fontSize: 12, fontWeight: "600" }}>
                {l.name_kk}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Нақты санат</Text>
        <View style={styles.chipWrap}>
          {(currentLayer?.categories || []).map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[
                styles.selectBtn,
                {
                  backgroundColor: categoryId === c.id ? colors.teal : colors.surface,
                  borderColor: categoryId === c.id ? colors.teal : colors.border,
                },
              ]}
              onPress={() => setCategoryId(c.id)}
            >
              <Text style={{ color: categoryId === c.id ? "#FFF" : colors.text, fontSize: 12, fontWeight: "600" }}>
                {c.name_kk}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {layerSlug === "lighting" && (
          <>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>Жарықтандыру жағдайы</Text>
            <View style={styles.chipWrap}>
              {LIGHTING_STATES.map((st) => (
                <TouchableOpacity
                  key={st.key}
                  style={[
                    styles.selectBtn,
                    {
                      backgroundColor: lightingStatus === st.key ? colors.warning : colors.surface,
                      borderColor: lightingStatus === st.key ? colors.warning : colors.border,
                    },
                  ]}
                  onPress={() => setLightingStatus(st.key)}
                >
                  <Text style={{ color: lightingStatus === st.key ? "#FFF" : colors.text, fontSize: 11.5, fontWeight: "600" }}>
                    {st.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
      </View>

      {/* Step 2: Kyzylorda Location Picker */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary, marginBottom: 0 }]}>
            2. ҚЫЗЫЛОРДА КАРТАСЫНДАҒЫ ОРНЫ
          </Text>
          <TouchableOpacity onPress={detectKyzylordaGPS} style={[styles.gpsTag, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="locate-outline" size={14} color={colors.teal} />
            <Text style={{ color: colors.teal, fontSize: 11.5, fontWeight: "700" }}>GPS</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 10 }}>
          {(areas || []).map((a) => (
            <TouchableOpacity
              key={a.id}
              style={[
                styles.areaBtn,
                {
                  borderColor: areaId === a.id ? colors.teal : colors.border,
                  backgroundColor: areaId === a.id ? `${colors.teal}18` : colors.surface,
                },
              ]}
              onPress={() => selectArea(a)}
            >
              <Text style={{ color: areaId === a.id ? colors.teal : colors.text, fontSize: 11.5, fontWeight: "600" }}>
                {a.name_kk}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={[styles.miniMap, { borderColor: colors.border }]}>
          <LeafletMapView
            html={pickerMapHtml}
            onMessage={(raw) => {
              try {
                const pos = JSON.parse(raw);
                setCoords({ lat: pos.lat, lng: pos.lng });
              } catch {
                // ignore
              }
            }}
          />
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 6 }}>
          Картаны түртіп нүктені жылжытыңыз • {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
        </Text>

        <Text style={[styles.fieldLabel, { color: colors.text }]}>Көше немесе бағдар (жеке үй мекенжайын жазбаңыз)</Text>
        <TextInput
          value={approxLocation}
          onChangeText={setApproxLocation}
          placeholder="Мысалы: Ақмешіт ш/а, жаяу жүргіншілер өткелі"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />
      </View>

      {/* Step 3: Description & Photo */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>3. СИПАТТАМА ЖӘНЕ ДЕРЕКТЕР</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
          {QUICK_TEMPLATES.map((tpl) => (
            <TouchableOpacity
              key={tpl}
              onPress={() => setDescription(tpl)}
              style={[styles.tplChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>{tpl}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Мәселені нақты сипаттаңыз..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.textArea, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          multiline
          textAlignVertical="top"
        />

        <Text style={{ color: colors.textSecondary, fontSize: 11.5, marginTop: 8 }}>
          Күні мен уақыты: {new Date().toLocaleString("kk-KZ")}
        </Text>

        <TouchableOpacity style={[styles.photoBtn, { borderColor: colors.border, backgroundColor: colors.surface }]} onPress={pickPhoto}>
          <Ionicons name="camera-outline" size={18} color={colors.teal} />
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>
            {photo ? "Фотосурет тіркелді ✓" : "Фотосурет қосу (міндетті емес)"}
          </Text>
        </TouchableOpacity>

        <View style={styles.switchRow}>
          <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: "600" }}>Анонимді түрде жіберу</Text>
          <Switch value={isAnonymous} onValueChange={setIsAnonymous} />
        </View>

        {!isAnonymous && (
          <TextInput
            value={contactInfo}
            onChangeText={setContactInfo}
            placeholder="Байланыс нөмірі (тек модератор көреді, жарияланбайды)"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { marginTop: 10, color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
        )}

        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: colors.navy }]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" }}>Хабарламаны тіркеу</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 36, gap: 12 },
  emergencyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderLeftWidth: 3.5,
  },
  card: { padding: 14, borderRadius: 10, borderWidth: 1 },
  sectionLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, marginBottom: 10 },
  fieldLabel: { fontSize: 12.5, fontWeight: "700", marginTop: 12, marginBottom: 6 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  selectBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 6, borderWidth: 1 },
  gpsTag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, borderWidth: 1 },
  areaBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1 },
  miniMap: { height: 185, borderRadius: 8, overflow: "hidden", borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, height: 42, fontSize: 13.5 },
  tplChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1 },
  textArea: { borderWidth: 1, borderRadius: 8, padding: 12, minHeight: 96, fontSize: 13.5 },
  photoBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 11,
    marginTop: 12,
  },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 },
  submitBtn: { marginTop: 16, paddingVertical: 13, borderRadius: 8, alignItems: "center" },
});

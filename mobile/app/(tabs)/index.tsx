import React from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../../src/api/client";
import { BrandHeader } from "../../src/components/BrandHeader";
import { SectionHeader, StatusBadge } from "../../src/components/UI";
import { useAppStore } from "../../src/store/useAppStore";
import { darkColors, lightColors } from "../../src/theme/colors";

interface LayerItem {
  id: number;
  slug: string;
  name_kk: string;
  report_count: number;
  color: string;
}

interface SafetyReportItem {
  id: number;
  tracking_code: string;
  title: string;
  layer_slug: string;
  layer_name_kk: string;
  category_name_kk: string;
  category_color: string;
  area_name_kk?: string;
  approx_location?: string;
  status: string;
  verification_status: string;
  data_source: string;
  created_at: string;
}

export default function HomeScreen() {
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const user = useAppStore((s) => s.user);
  const colors = theme === "dark" ? darkColors : lightColors;

  const { data: layers } = useQuery({
    queryKey: ["kyzylorda-layers"],
    queryFn: () => apiRequest<LayerItem[]>("/map/layers"),
  });

  const { data: reports, isLoading } = useQuery({
    queryKey: ["kyzylorda-home-reports"],
    queryFn: () => apiRequest<SafetyReportItem[]>("/map/reports?include_unverified=false"),
  });

  const totalCityReports = layers?.reduce((acc, l) => acc + l.report_count, 0) ?? 0;
  const lightingCount = layers?.find((l) => l.slug === "lighting")?.report_count ?? 0;
  const verifiedCount = reports?.length ?? 0;

  const quickModules = [
    {
      title: "Қызылорда қауіпсіздік картасы",
      subtitle: "Жарықтандыру, жол және оқиғалар қабаттары",
      icon: "map-outline" as const,
      route: "/(tabs)/map",
    },
    {
      title: "Хабарламаны AI арқылы тексеру",
      subtitle: "SMS, WhatsApp және сілтемелерді талдау",
      icon: "scan-outline" as const,
      route: "/analyzer",
    },
    {
      title: "Қауіпсіздік AI көмекшісі",
      subtitle: "Алаяқтықтан қорғану бойынша кеңесші",
      icon: "chatbox-ellipses-outline" as const,
      route: "/(tabs)/assistant",
    },
    {
      title: "Қала қауіпсіздігі туралы хабарлау",
      subtitle: "Жарық, жол немесе қоғамдық мәселе жіберу",
      icon: "alert-circle-outline" as const,
      route: "/report-new",
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <BrandHeader
        title="Заң мен тәртіп"
        subtitle="Қоғамдық қауіпсіздік платформасы"
        cityTag="Қызылорда"
        rightSlot={
          user ? (
            <TouchableOpacity
              onPress={() => router.push("/settings")}
              style={[styles.iconBtn, { backgroundColor: colors.navySecondary }]}
            >
              <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => router.push("/auth")}
              style={[styles.authChip, { backgroundColor: colors.teal }]}
            >
              <Text style={styles.authChipText}>Кіру</Text>
            </TouchableOpacity>
          )
        }
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* City Monitoring Context Strip */}
        <View style={[styles.cityStrip, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cityStripLeft}>
            <Ionicons name="location-outline" size={17} color={colors.teal} />
            <View>
              <Text style={[styles.cityLabel, { color: colors.text }]}>Қызылорда қаласы</Text>
              <Text style={[styles.cityCoords, { color: colors.textSecondary }]}>
                Мониторинг аумағы • 44.8488° N, 65.4823° E
              </Text>
            </View>
          </View>
          <StatusBadge label="Белсенді" color={colors.success} />
        </View>

        {/* Live City Safety Metrics */}
        <View style={styles.metricsRow}>
          <View style={[styles.metricBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.metricVal, { color: colors.text }]}>{totalCityReports}</Text>
            <Text style={[styles.metricLbl, { color: colors.textSecondary }]}>Белсенді нүкте</Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.metricVal, { color: colors.warning }]}>{lightingCount}</Text>
            <Text style={[styles.metricLbl, { color: colors.textSecondary }]}>Көше жарығы</Text>
          </View>
          <View style={[styles.metricBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.metricVal, { color: colors.success }]}>{verifiedCount}</Text>
            <Text style={[styles.metricLbl, { color: colors.textSecondary }]}>Расталған</Text>
          </View>
        </View>

        {/* Interactive Kyzylorda Map Preview Card */}
        <TouchableOpacity
          style={[styles.mapPreview, { backgroundColor: colors.navy, borderColor: colors.navySecondary }]}
          onPress={() => router.push("/(tabs)/map")}
          activeOpacity={0.92}
        >
          <View style={styles.mapPreviewTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.mapEyebrow}>ҚАЛАЛЫҚ GIS МОНИТОРИНГ</Text>
              <Text style={styles.mapPreviewTitle}>Қызылорда қауіпсіздік картасы</Text>
              <Text style={styles.mapPreviewDesc}>
                Түнгі жарықтандыру, жаяу жүргіншілер өткелдері және расталған қауіпсіздік хабарламалары
              </Text>
            </View>
            <View style={[styles.mapIconBox, { backgroundColor: colors.navySecondary, borderColor: colors.teal }]}>
              <Ionicons name="layers-outline" size={22} color={colors.teal} />
            </View>
          </View>

          <View style={styles.layerPillsPreview}>
            {(layers || []).map((l) => (
              <View key={l.id} style={styles.previewTag}>
                <View style={[styles.dot, { backgroundColor: l.color }]} />
                <Text style={styles.previewTagText}>
                  {l.name_kk} ({l.report_count})
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.mapPreviewFooter}>
            <Text style={{ color: "#D9E6F2", fontSize: 12.5, fontWeight: "600" }}>
              Картаны және түнгі режимді ашу
            </Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </View>
        </TouchableOpacity>

        {/* Official Safety Notice */}
        <View
          style={[
            styles.noticeBox,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderLeftColor: colors.warning,
            },
          ]}
        >
          <View style={styles.noticeHeader}>
            <Ionicons name="information-circle-outline" size={17} color={colors.warning} />
            <Text style={[styles.noticeTitle, { color: colors.text }]}>Қауіпсіздік хабарландыруы</Text>
          </View>
          <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
            1414 немесе банк атынан келген SMS-кодтарды ешкімге бермеңіз. Шұғыл қауіп жағдайында 102 (Полиция) немесе 112 (ТЖМ) нөміріне қоңырау шалыңыз.
          </Text>
        </View>

        {/* Core Modules — Structured GovTech List */}
        <SectionHeader title="Негізгі қызметтер" colors={colors} />
        <View style={[styles.moduleList, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {quickModules.map((mod, idx) => (
            <TouchableOpacity
              key={mod.title}
              style={[
                styles.moduleRow,
                idx < quickModules.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
              ]}
              onPress={() => router.push(mod.route as never)}
              activeOpacity={0.75}
            >
              <View style={[styles.moduleIcon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Ionicons name={mod.icon} size={20} color={colors.teal} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.moduleTitle, { color: colors.text }]}>{mod.title}</Text>
                <Text style={[styles.moduleSub, { color: colors.textSecondary }]}>{mod.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Recent Verified Kyzylorda Reports */}
        <SectionHeader
          title="Қызылорда бойынша расталған хабарламалар"
          actionLabel="Барлығы"
          onAction={() => router.push("/(tabs)/reports")}
          colors={colors}
        />

        {isLoading ? (
          <ActivityIndicator color={colors.teal} style={{ marginVertical: 20 }} />
        ) : reports && reports.length > 0 ? (
          reports.slice(0, 4).map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.reportCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => router.push("/(tabs)/map")}
              activeOpacity={0.85}
            >
              <View style={styles.reportTop}>
                <StatusBadge label={item.category_name_kk} color={item.category_color} />
                <Text style={[styles.reportCode, { color: colors.textSecondary }]}>{item.tracking_code}</Text>
              </View>
              <Text style={[styles.reportTitle, { color: colors.text }]}>{item.title}</Text>
              <View style={styles.reportFooter}>
                <Text style={[styles.reportMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                  {item.area_name_kk || "Қызылорда"} • {item.data_source}
                </Text>
                <Text style={{ color: colors.success, fontSize: 11.5, fontWeight: "700" }}>
                  {item.verification_status}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <Text style={{ color: colors.textSecondary, textAlign: "center", marginVertical: 16, fontSize: 13 }}>
            Әзірге расталған қалалық хабарламалар жоқ.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  iconBtn: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  authChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  authChipText: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "700" },
  cityStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  cityStripLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  cityLabel: { fontSize: 14, fontWeight: "700" },
  cityCoords: { fontSize: 11.5, marginTop: 1 },
  metricsRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
  metricBox: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  metricVal: { fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  metricLbl: { fontSize: 11.5, marginTop: 2, fontWeight: "500" },
  mapPreview: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  mapPreviewTop: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  mapEyebrow: { color: "#7CC6C9", fontSize: 10.5, fontWeight: "700", letterSpacing: 0.8, marginBottom: 4 },
  mapPreviewTitle: { color: "#FFFFFF", fontSize: 17, fontWeight: "700", marginBottom: 4 },
  mapPreviewDesc: { color: "#B8C9DA", fontSize: 12.5, lineHeight: 18 },
  mapIconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  layerPillsPreview: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
    marginBottom: 12,
  },
  previewTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.07)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  previewTagText: { color: "#DCE6F0", fontSize: 11, fontWeight: "500" },
  mapPreviewFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  noticeBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderLeftWidth: 3.5,
    marginBottom: 4,
  },
  noticeHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  noticeTitle: { fontSize: 13, fontWeight: "700" },
  noticeText: { fontSize: 12.5, lineHeight: 18 },
  moduleList: { borderRadius: 10, borderWidth: 1, overflow: "hidden" },
  moduleRow: { flexDirection: "row", alignItems: "center", padding: 13, gap: 12 },
  moduleIcon: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  moduleTitle: { fontSize: 14, fontWeight: "700" },
  moduleSub: { fontSize: 12, marginTop: 2 },
  reportCard: {
    padding: 13,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  reportTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  reportCode: { fontSize: 11, fontWeight: "600" },
  reportTitle: { fontSize: 14, fontWeight: "700", lineHeight: 19, marginBottom: 6 },
  reportFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  reportMeta: { fontSize: 11.5, flex: 1 },
});

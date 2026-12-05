import React, { useState } from "react";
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
import { StatusBadge } from "../../src/components/UI";
import { useAppStore } from "../../src/store/useAppStore";
import { darkColors, lightColors } from "../../src/theme/colors";

interface SafetyReportItem {
  id: number;
  tracking_code: string;
  layer_name_kk: string;
  category_name_kk: string;
  category_color: string;
  area_name_kk?: string;
  approx_location?: string;
  title: string;
  description: string;
  status: string;
  verification_status: string;
  data_source: string;
  created_at: string;
}

export default function ReportsScreen() {
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const user = useAppStore((s) => s.user);
  const colors = theme === "dark" ? darkColors : lightColors;

  const [tab, setTab] = useState<"city" | "my">("city");

  const { data: cityReports, isLoading: loadingCity } = useQuery({
    queryKey: ["kyzylorda-reports-tab"],
    queryFn: () => apiRequest<SafetyReportItem[]>("/map/reports"),
  });

  const { data: myReports, isLoading: loadingMy } = useQuery({
    queryKey: ["kyzylorda-my-reports"],
    queryFn: () => apiRequest<SafetyReportItem[]>("/map/reports/my"),
    enabled: !!user && tab === "my",
  });

  const list = tab === "my" ? myReports : cityReports;
  const isLoading = tab === "my" ? loadingMy : loadingCity;

  const statusColor = (status: string) => {
    if (status === "Шешілді" || status === "Расталды") return colors.success;
    if (status === "Қабылданбады") return colors.danger;
    if (status === "Тексерілуде") return colors.warning;
    return colors.info;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <BrandHeader title="Өтініштер" subtitle="Қызылорда қаласы бойынша тіркелген хабарламалар" />

      <View style={[styles.tabRow, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "city" && { borderBottomColor: colors.teal, borderBottomWidth: 2.5 }]}
          onPress={() => setTab("city")}
        >
          <Text style={{ color: tab === "city" ? colors.text : colors.textSecondary, fontWeight: "700", fontSize: 13 }}>
            Қала хабарламалары
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "my" && { borderBottomColor: colors.teal, borderBottomWidth: 2.5 }]}
          onPress={() => setTab("my")}
        >
          <Text style={{ color: tab === "my" ? colors.text : colors.textSecondary, fontWeight: "700", fontSize: 13 }}>
            Менің өтініштерім
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity
          style={[styles.newBtn, { backgroundColor: colors.navy }]}
          onPress={() => router.push("/report-new")}
        >
          <Ionicons name="add-outline" size={20} color="#FFFFFF" />
          <Text style={styles.newBtnText}>Қала қауіпсіздігі туралы хабарлау</Text>
        </TouchableOpacity>

        {tab === "my" && !user ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="lock-closed-outline" size={28} color={colors.textSecondary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Жүйеге кіру қажет</Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Жеке өтініштеріңіздің мәртебесін бақылау үшін тіркелгіңізге кіріңіз.
            </Text>
            <TouchableOpacity
              style={[styles.loginBtn, { backgroundColor: colors.teal }]}
              onPress={() => router.push("/auth")}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13 }}>Кіру / Тіркелу</Text>
            </TouchableOpacity>
          </View>
        ) : isLoading ? (
          <ActivityIndicator color={colors.teal} style={{ marginTop: 32 }} />
        ) : list && list.length > 0 ? (
          list.map((item) => (
            <View
              key={item.id}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={styles.cardTop}>
                <StatusBadge label={item.category_name_kk} color={item.category_color} />
                <StatusBadge label={item.status} color={statusColor(item.status)} />
              </View>
              <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
              <Text style={[styles.desc, { color: colors.textSecondary }]} numberOfLines={3}>
                {item.description}
              </Text>
              <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {item.tracking_code} • {item.area_name_kk || "Қызылорда"}
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{item.data_source}</Text>
              </View>
            </View>
          ))
        ) : (
          <Text style={{ color: colors.textSecondary, textAlign: "center", marginTop: 28, fontSize: 13 }}>
            Хабарламалар табылмады.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  tabRow: { flexDirection: "row", borderBottomWidth: 1 },
  tabBtn: { flex: 1, alignItems: "center", paddingVertical: 12 },
  scroll: { padding: 14, paddingBottom: 32 },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    borderRadius: 8,
    gap: 8,
    marginBottom: 14,
  },
  newBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13.5 },
  card: { padding: 14, borderRadius: 10, borderWidth: 1, marginBottom: 10 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 },
  title: { fontSize: 14.5, fontWeight: "700", marginBottom: 4 },
  desc: { fontSize: 12.5, lineHeight: 18, marginBottom: 10 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", paddingTop: 8, borderTopWidth: 1 },
  meta: { fontSize: 11 },
  emptyCard: { padding: 24, borderRadius: 10, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: "700" },
  emptySub: { fontSize: 12.5, textAlign: "center", lineHeight: 18 },
  loginBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8, marginTop: 6 },
});

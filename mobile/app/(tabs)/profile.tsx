import React from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../../src/api/client";
import { BrandHeader } from "../../src/components/BrandHeader";
import { StatusBadge } from "../../src/components/UI";
import { useAppStore } from "../../src/store/useAppStore";
import { darkColors, lightColors } from "../../src/theme/colors";

interface AIHistoryItem {
  id: number;
  source_type: string;
  input_preview?: string;
  risk_score: number;
  risk_level: string;
  created_at: string;
}

export default function ProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useAppStore((s) => s.theme);
  const user = useAppStore((s) => s.user);
  const refreshToken = useAppStore((s) => s.refreshToken);
  const logout = useAppStore((s) => s.logout);
  const colors = theme === "dark" ? darkColors : lightColors;

  const { data: aiHistory } = useQuery({
    queryKey: ["ai-history"],
    queryFn: () => apiRequest<AIHistoryItem[]>("/ai/history"),
    enabled: !!user,
  });

  const handleClearAiHistory = () => {
    Alert.alert("Тарихты өшіру", "AI талдау тарихын толығымен өшіргіңіз келе ме?", [
      { text: "Болдырмау", style: "cancel" },
      {
        text: "Өшіру",
        style: "destructive",
        onPress: async () => {
          try {
            await apiRequest("/ai/history", { method: "DELETE" });
            queryClient.invalidateQueries({ queryKey: ["ai-history"] });
          } catch (e: any) {
            Alert.alert("Қате", e.message);
          }
        },
      },
    ]);
  };

  const handleLogout = async () => {
    if (refreshToken) {
      try {
        await apiRequest("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      } catch {
        // ignore
      }
    }
    logout();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <BrandHeader
        title="Профиль"
        subtitle={user ? user.email : "Қонақ режимі"}
        cityTag="Қызылорда"
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.userRow}>
            <View style={[styles.avatar, { backgroundColor: colors.navy }]}>
              <Ionicons name="person-outline" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.text }]}>
                {user ? user.profile?.full_name || "Азамат" : "Қонақ пайдаланушы"}
              </Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {user ? `${user.profile?.city || "Қызылорда қаласы"}` : "Өтініштерді бақылау үшін жүйеге кіріңіз"}
              </Text>
            </View>
            {user && (
              <StatusBadge
                label={user.role === "ADMIN" ? "Әкімші" : "Азамат"}
                color={user.role === "ADMIN" ? colors.teal : colors.info}
              />
            )}
          </View>

          {!user && (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.navy }]}
              onPress={() => router.push("/auth")}
            >
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13.5 }}>Кіру немесе тіркелу</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.menuCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <MenuRow
            icon="document-text-outline"
            label="Менің қалалық өтініштерім"
            onPress={() => router.push("/(tabs)/reports")}
            colors={colors}
          />
          <MenuRow
            icon="scan-outline"
            label="Хабарламаны AI арқылы тексеру"
            onPress={() => router.push("/analyzer")}
            colors={colors}
          />
          <MenuRow
            icon="chatbox-outline"
            label="Пікір және ұсыныс қалдыру"
            onPress={() => router.push("/feedback")}
            colors={colors}
          />
          <MenuRow
            icon="settings-outline"
            label="Баптаулар, тақырып және қауіпсіздік"
            onPress={() => router.push("/settings")}
            colors={colors}
            isLast
          />
        </View>

        {user && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.historyHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Сақталған AI талдаулар</Text>
              {aiHistory && aiHistory.length > 0 && (
                <TouchableOpacity onPress={handleClearAiHistory}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: "600" }}>Тазарту</Text>
                </TouchableOpacity>
              )}
            </View>
            {aiHistory && aiHistory.length > 0 ? (
              aiHistory.slice(0, 5).map((h) => (
                <View key={h.id} style={[styles.historyItem, { borderTopColor: colors.border }]}>
                  <Text style={[styles.historyTitle, { color: colors.text }]} numberOfLines={1}>
                    {h.input_preview || "Мәтін сақталмаған"}
                  </Text>
                  <Text style={{ color: h.risk_score >= 45 ? colors.danger : colors.success, fontSize: 11.5, fontWeight: "700" }}>
                    {h.risk_level} ({h.risk_score}/100)
                  </Text>
                </View>
              ))
            ) : (
              <Text style={{ color: colors.textSecondary, fontSize: 12.5 }}>
                Әдепкі бойынша талданған хабарламалар сақталмайды.
              </Text>
            )}
          </View>
        )}

        {user && (
          <TouchableOpacity style={[styles.logoutBtn, { borderColor: colors.danger }]} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={18} color={colors.danger} />
            <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 13.5 }}>Жүйеден шығу</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuRow({
  icon,
  label,
  onPress,
  colors,
  isLast = false,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  colors: any;
  isLast?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.menuRow, !isLast && { borderBottomWidth: 1, borderBottomColor: colors.border }]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={19} color={colors.teal} />
      <Text style={[styles.menuText, { color: colors.text }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 14, paddingBottom: 36, gap: 12 },
  card: { padding: 15, borderRadius: 10, borderWidth: 1 },
  userRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 15.5, fontWeight: "700" },
  sub: { fontSize: 12, marginTop: 2 },
  primaryBtn: { marginTop: 14, paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  menuCard: { borderRadius: 10, borderWidth: 1, overflow: "hidden" },
  menuRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  menuText: { flex: 1, fontSize: 13.5, fontWeight: "600" },
  historyHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  sectionTitle: { fontSize: 14, fontWeight: "700" },
  historyItem: { paddingVertical: 8, borderTopWidth: 1, gap: 2 },
  historyTitle: { fontSize: 12.5, fontWeight: "600" },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
});

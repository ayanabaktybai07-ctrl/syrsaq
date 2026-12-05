import React, { useState } from "react";
import { Alert, Linking, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest, getApiUrl } from "../src/api/client";
import { AuthUser, useAppStore } from "../src/store/useAppStore";
import { darkColors, lightColors } from "../src/theme/colors";

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const logout = useAppStore((s) => s.logout);
  const adminPreviewAsUser = useAppStore((s) => s.adminPreviewAsUser);
  const setAdminPreviewAsUser = useAppStore((s) => s.setAdminPreviewAsUser);
  const setCustomApiUrl = useAppStore((s) => s.setCustomApiUrl);
  const [serverInput, setServerInput] = useState(getApiUrl());

  const colors = theme === "dark" ? darkColors : lightColors;

  const isAdminSession = user?.role === "ADMIN";
  const showAdminEntry = isAdminSession && !adminPreviewAsUser;

  const toggleTheme = async (isDark: boolean) => {
    const next = isDark ? "dark" : "light";
    setTheme(next);
    if (user) {
      try {
        const updated = await apiRequest<AuthUser>("/users/me", {
          method: "PATCH",
          body: JSON.stringify({ theme: next }),
        });
        setUser(updated);
      } catch {
        // local state updated
      }
    }
  };

  const toggleAiConsent = async (val: boolean) => {
    if (!user) return;
    try {
      const updated = await apiRequest<AuthUser>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ ai_consent_given: val }),
      });
      setUser(updated);
    } catch (e: any) {
      Alert.alert("Қате", e.message);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Тіркелгіні жою",
      "Барлық жеке деректеріңіз бен AI тарихыңыз өшіріледі. Жалғастырасыз ба?",
      [
        { text: "Болдырмау", style: "cancel" },
        {
          text: "Жою",
          style: "destructive",
          onPress: async () => {
            try {
              await apiRequest("/users/me", { method: "DELETE" });
              logout();
              router.replace("/(tabs)");
            } catch (e: any) {
              Alert.alert("Қате", e.message);
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {showAdminEntry ? "Әкімшілік панель" : "Пайдаланушы профилі"}
        </Text>
        {showAdminEntry ? (
          <>
            <Text style={{ color: colors.textSecondary, fontSize: 12.5, lineHeight: 18 }}>
              Қызылорда қаласының қауіпсіздік мониторингі мен толық модерация веб-панельде қолжетімді.
            </Text>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.navy }]}
              onPress={() => Linking.openURL("http://localhost:5173")}
            >
              <Ionicons name="shield-outline" size={17} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13.5 }}>Әкімшілік панельді ашу</Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={{ color: colors.textSecondary, fontSize: 12.5 }}>
            {user ? `Белсенді тіркелгі: ${user.email}` : "Қонақ режимі белсенді."}
          </Text>
        )}

        {isAdminSession && (
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1, fontSize: 13 }}>
              Пайдаланушы интерфейсін алдын ала көру
            </Text>
            <Switch value={adminPreviewAsUser} onValueChange={setAdminPreviewAsUser} />
          </View>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Көрініс және тіл</Text>
        <View style={styles.row}>
          <Text style={{ color: colors.text, fontSize: 13.5 }}>Қараңғы тақырып (Dark Mode)</Text>
          <Switch value={theme === "dark"} onValueChange={toggleTheme} />
        </View>
        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}>
          <Text style={{ color: colors.text, fontSize: 13.5 }}>Интерфейс тілі</Text>
          <Text style={{ color: colors.teal, fontWeight: "700", fontSize: 13 }}>Қазақша (KK)</Text>
        </View>
      </View>

      {user && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Құпиялылық және қауіпсіздік</Text>
          <View style={styles.row}>
            <Text style={{ color: colors.text, flex: 1, fontSize: 13 }}>
              Сыртқы AI-ға хабарлама жіберуге келісім
            </Text>
            <Switch value={!!user.profile?.ai_consent_given} onValueChange={toggleAiConsent} />
          </View>
          {user.role === "USER" && (
            <TouchableOpacity onPress={handleDeleteAccount} style={{ marginTop: 8 }}>
              <Text style={{ color: colors.danger, fontWeight: "700", fontSize: 13 }}>
                Тіркелгіні толығымен жою
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Сервер байланысы (API)</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
          Жергілікті немесе бұлттық сервер мекенжайын өзгертуге болады:
        </Text>
        <TextInput
          value={serverInput}
          onChangeText={setServerInput}
          autoCapitalize="none"
          placeholder="http://172.20.10.3:8000/api"
          placeholderTextColor={colors.textSecondary}
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            color: colors.text,
            borderRadius: 8,
            paddingHorizontal: 10,
            height: 40,
            fontSize: 13,
          }}
        />
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: colors.teal }]}
          onPress={() => {
            setCustomApiUrl(serverInput.trim() || null);
            Alert.alert("Сақталды", `Жаңа API мекенжайы: ${serverInput.trim()}`);
          }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 13 }}>Сервер мекенжайын сақтау</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Қосымша туралы</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12.5, lineHeight: 19 }}>
          «Заң мен тәртіп» (v1.1.0) — Қызылорда қаласының тұрғындарына арналған қоғамдық қауіпсіздік және Smart City мониторинг платформасы (InnoFest).
          {"\n"}Шұғыл қызметтер: 102 (Полиция), 112 (ТЖМ), 1414 (Бірыңғай байланыс орталығы).
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 36, gap: 12 },
  card: { padding: 15, borderRadius: 10, borderWidth: 1, gap: 10 },
  sectionTitle: { fontSize: 14.5, fontWeight: "700" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    borderRadius: 8,
    gap: 8,
  },
});

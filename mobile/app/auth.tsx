import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest, getApiUrl } from "../src/api/client";
import { AuthUser, useAppStore } from "../src/store/useAppStore";
import { darkColors, lightColors } from "../src/theme/colors";

export default function AuthScreen() {
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const setAuth = useAppStore((s) => s.setAuth);
  const enterGuestMode = useAppStore((s) => s.enterGuestMode);
  const colors = theme === "dark" ? darkColors : lightColors;

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("Қызылорда");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!email.trim() || password.length < 8) {
      Alert.alert("Қате", "Дұрыс email және кемінде 8 таңбалы құпиясөз енгізіңіз.");
      return;
    }
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const body =
        mode === "login"
          ? { email: email.trim(), password }
          : { email: email.trim(), password, full_name: fullName.trim() || "Азамат", city };

      const tokens = await apiRequest<{ access_token: string; refresh_token: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });

      const meRes = await fetch(`${getApiUrl()}/users/me`, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      const userData = (await meRes.json()) as AuthUser;
      setAuth(tokens.access_token, tokens.refresh_token, userData);
      router.replace("/(tabs)");
    } catch (e: any) {
      Alert.alert("Қате", e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.brandRow}>
          <View style={[styles.logoMark, { backgroundColor: colors.navy, borderColor: colors.teal }]}>
            <Ionicons name="shield-half-outline" size={20} color="#FFFFFF" />
          </View>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>
              {mode === "login" ? "Жүйеге кіру" : "Тіркелу"}
            </Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              Заң мен тәртіп • Қызылорда қаласы
            </Text>
          </View>
        </View>

        {mode === "register" && (
          <>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Толық аты-жөніңіз"
              placeholderTextColor={colors.textSecondary}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            />
            <TextInput
              value={city}
              onChangeText={setCity}
              placeholder="Қала"
              placeholderTextColor={colors.textSecondary}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            />
          </>
        )}

        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Электрондық пошта"
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          keyboardType="email-address"
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />

        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Құпиясөз (кемінде 8 таңба)"
          placeholderTextColor={colors.textSecondary}
          secureTextEntry
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        />

        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.navy }]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14.5 }}>
              {mode === "login" ? "Кіру" : "Тіркелу"}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setMode(mode === "login" ? "register" : "login")} style={styles.switchBtn}>
          <Text style={{ color: colors.teal, fontWeight: "600", fontSize: 13 }}>
            {mode === "login" ? "Тіркелгіңіз жоқ па? Тіркелу" : "Тіркелгіңіз бар ма? Кіру"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            enterGuestMode();
            router.replace("/(tabs)");
          }}
          style={[styles.guestBtn, { borderColor: colors.border }]}
        >
          <Text style={{ color: colors.textSecondary, fontWeight: "600", fontSize: 13 }}>
            Қонақ режимімен жалғастыру
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, justifyContent: "center", flexGrow: 1 },
  card: { padding: 20, borderRadius: 10, borderWidth: 1, gap: 12 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  logoMark: { width: 40, height: 40, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 19, fontWeight: "800" },
  sub: { fontSize: 12, marginTop: 2 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, height: 44, fontSize: 14 },
  primaryBtn: { paddingVertical: 13, borderRadius: 8, alignItems: "center", marginTop: 4 },
  switchBtn: { alignItems: "center", paddingVertical: 6 },
  guestBtn: { borderWidth: 1, borderRadius: 8, paddingVertical: 11, alignItems: "center" },
});

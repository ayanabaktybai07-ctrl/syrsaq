import React, { useState } from "react";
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
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../src/api/client";
import { StatusBadge } from "../src/components/UI";
import { useAppStore } from "../src/store/useAppStore";
import { darkColors, lightColors } from "../src/theme/colors";

interface AnalysisResult {
  risk_score: number;
  risk_level: string;
  indicators: string[];
  explanation_kk: string;
  next_steps_kk: string[];
  recommendations_kk: string;
  is_preliminary: boolean;
  provider: string;
  disclaimer_kk: string;
}

export default function AnalyzerScreen() {
  const theme = useAppStore((s) => s.theme);
  const user = useAppStore((s) => s.user);
  const colors = theme === "dark" ? darkColors : lightColors;

  const [sourceType, setSourceType] = useState<"sms" | "whatsapp" | "phone">("sms");
  const [text, setText] = useState("");
  const [phone, setPhone] = useState("");
  const [consentExternal, setConsentExternal] = useState(user?.profile?.ai_consent_given ?? false);
  const [saveHistory, setSaveHistory] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const handleAnalyze = async () => {
    if (text.trim().length < 2) {
      Alert.alert("Ескерту", "Талдау үшін хабарлама мәтінін енгізіңіз.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<AnalysisResult>("/ai/analyze-message", {
        method: "POST",
        body: JSON.stringify({
          text: text.trim(),
          source_type: sourceType,
          phone_number: phone.trim() || null,
          consent_external_ai: consentExternal,
          save_to_history: !!user && saveHistory,
        }),
      });
      setResult(res);
    } catch (e: any) {
      Alert.alert("Қате", e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadScreenshot = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Рұқсат қажет", "Скриншот таңдау үшін галереяға рұқсат беріңіз.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (picked.canceled || !picked.assets.length) return;

    const asset = picked.assets[0];
    const formData = new FormData();
    formData.append("file", {
      uri: asset.uri,
      name: asset.fileName || "screenshot.jpg",
      type: asset.mimeType || "image/jpeg",
    } as any);

    setLoading(true);
    try {
      const res = await apiRequest<{
        ocr_available: boolean;
        extracted_text: string;
        message_kk: string;
        analysis: AnalysisResult | null;
      }>(`/ai/analyze-image?consent_external_ai=${consentExternal}`, {
        method: "POST",
        body: formData,
      });
      if (res.extracted_text) setText(res.extracted_text);
      if (res.analysis) setResult(res.analysis);
      Alert.alert("OCR талдау", res.message_kk);
    } catch (e: any) {
      Alert.alert("Қате", e.message);
    } finally {
      setLoading(false);
    }
  };

  const riskColor = (score: number) => {
    if (score >= 75) return colors.danger;
    if (score >= 45) return colors.warning;
    if (score >= 20) return colors.info;
    return colors.success;
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      {/* Cybersecurity Header Info */}
      <View style={[styles.introStrip, { backgroundColor: colors.navy, borderColor: colors.navySecondary }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.teal} />
          <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "700" }}>Киберқауіпсіздік талдау модулі</Text>
        </View>
        <Text style={{ color: "#B8C9DA", fontSize: 12, lineHeight: 17 }}>
          Фишингтік сілтемелерді, SMS-код сұрауларын және әлеуметтік инженерия белгілерін автоматты түрде тексереді.
        </Text>
      </View>

      {/* Segmented Source Selector */}
      <View style={[styles.segmentWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {[
          { key: "sms", label: "SMS хабарлама" },
          { key: "whatsapp", label: "WhatsApp" },
          { key: "phone", label: "Телефон нөмірі" },
        ].map((item) => (
          <TouchableOpacity
            key={item.key}
            style={[
              styles.segmentBtn,
              sourceType === item.key && { backgroundColor: colors.navy },
            ]}
            onPress={() => setSourceType(item.key as any)}
          >
            <Text style={{ color: sourceType === item.key ? "#FFFFFF" : colors.textSecondary, fontSize: 12, fontWeight: "700" }}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Input Console */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.label, { color: colors.text }]}>Жіберуші нөмірі (міндетті емес)</Text>
        <TextInput
          value={phone}
          onChangeText={setPhone}
          placeholder="+7 7XX XXX XX XX"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          keyboardType="phone-pad"
        />

        <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>Тексерілетін хабарлама мәтіні</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Күмәнді хабарлама мәтінін осында енгізіңіз..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.textArea, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          multiline
          textAlignVertical="top"
        />

        <TouchableOpacity
          style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
          onPress={handleUploadScreenshot}
        >
          <Ionicons name="scan-outline" size={17} color={colors.teal} />
          <Text style={{ color: colors.text, fontWeight: "600", fontSize: 13 }}>Скриншоттан мәтін оқу (OCR)</Text>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
            Сыртқы AI API арқылы өңдеуге келісім
          </Text>
          <Switch value={consentExternal} onValueChange={setConsentExternal} />
        </View>

        {user && (
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>
              Талдау нәтижесін профиль тарихында сақтау
            </Text>
            <Switch value={saveHistory} onValueChange={setSaveHistory} />
          </View>
        )}

        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.navy }]}
          onPress={handleAnalyze}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="analytics-outline" size={18} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontSize: 14.5, fontWeight: "700" }}>Талдауды бастау</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Structured Threat Assessment Report */}
      {result && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderTopWidth: 3, borderTopColor: riskColor(result.risk_score) }]}>
          <View style={styles.resultHeader}>
            <View>
              <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 }}>
                ТӘУЕКЕЛ БАҒАЛАУЫ
              </Text>
              <Text style={{ color: riskColor(result.risk_score), fontSize: 19, fontWeight: "800", marginTop: 2 }}>
                {result.risk_level}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>{result.risk_score}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 11 }}>100 балдан</Text>
            </View>
          </View>

          {/* Linear Progress Meter */}
          <View style={[styles.meterTrack, { backgroundColor: colors.surface }]}>
            <View
              style={[
                styles.meterFill,
                { width: `${Math.max(4, result.risk_score)}%`, backgroundColor: riskColor(result.risk_score) },
              ]}
            />
          </View>

          {result.is_preliminary && (
            <View style={{ marginBottom: 10 }}>
              <StatusBadge label="Алдын ала жергілікті талдау" color={colors.info} />
            </View>
          )}

          <Text style={[styles.subHead, { color: colors.text }]}>Қорытынды</Text>
          <Text style={[styles.bodyText, { color: colors.text }]}>{result.explanation_kk}</Text>

          {result.indicators.length > 0 && (
            <>
              <Text style={[styles.subHead, { color: colors.text }]}>Анықталған қауіп белгілері</Text>
              <View style={[styles.listBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {result.indicators.map((ind, idx) => (
                  <View key={idx} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                    <Ionicons name="alert-circle" size={15} color={colors.danger} style={{ marginTop: 2 }} />
                    <Text style={{ color: colors.text, fontSize: 13, flex: 1, lineHeight: 18 }}>{ind}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          <Text style={[styles.subHead, { color: colors.text }]}>Қауіпсіздік ұсыныстары</Text>
          {result.next_steps_kk.map((step, idx) => (
            <Text key={idx} style={[styles.stepText, { color: colors.text }]}>
              {idx + 1}. {step}
            </Text>
          ))}

          <Text style={[styles.disclaimer, { color: colors.textSecondary }]}>{result.disclaimer_kk}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 36, gap: 12 },
  introStrip: { padding: 14, borderRadius: 10, borderWidth: 1 },
  segmentWrap: { flexDirection: "row", padding: 3, borderRadius: 8, borderWidth: 1 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: "center" },
  card: { padding: 15, borderRadius: 10, borderWidth: 1 },
  label: { fontSize: 12.5, fontWeight: "700", marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, height: 42, fontSize: 13.5 },
  textArea: { borderWidth: 1, borderRadius: 8, padding: 12, minHeight: 120, fontSize: 13.5 },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 11,
    marginTop: 10,
  },
  divider: { height: 1, marginVertical: 12 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 8 },
  switchLabel: { flex: 1, fontSize: 12.5 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 8,
    marginTop: 8,
  },
  resultHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  meterTrack: { height: 7, borderRadius: 4, overflow: "hidden", marginBottom: 12 },
  meterFill: { height: "100%", borderRadius: 4 },
  subHead: { fontSize: 13, fontWeight: "700", marginTop: 10, marginBottom: 5 },
  bodyText: { fontSize: 13.5, lineHeight: 20 },
  listBox: { padding: 10, borderRadius: 8, borderWidth: 1, gap: 6 },
  stepText: { fontSize: 13, lineHeight: 19, marginBottom: 4 },
  disclaimer: { fontSize: 11, lineHeight: 16, marginTop: 12 },
});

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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../src/api/client";
import { StatusBadge } from "../src/components/UI";
import { useAppStore } from "../src/store/useAppStore";
import { darkColors, lightColors } from "../src/theme/colors";

interface FeedbackItem {
  id: number;
  category: string;
  message: string;
  rating: number;
  status: string;
  created_at: string;
  responses: { id: number; response_text: string }[];
}

export default function FeedbackScreen() {
  const queryClient = useQueryClient();
  const theme = useAppStore((s) => s.theme);
  const user = useAppStore((s) => s.user);
  const colors = theme === "dark" ? darkColors : lightColors;

  const [category, setCategory] = useState("Жалпы пікір");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const { data: myFeedback } = useQuery({
    queryKey: ["my-feedback"],
    queryFn: () => apiRequest<FeedbackItem[]>("/feedback/my"),
    enabled: !!user,
  });

  const handleSubmit = async () => {
    if (message.trim().length < 5) {
      Alert.alert("Ескерту", "Пікіріңіз кемінде 5 таңбадан тұруы тиіс.");
      return;
    }
    setSending(true);
    try {
      await apiRequest("/feedback", {
        method: "POST",
        body: JSON.stringify({ category, message: message.trim(), rating }),
      });
      setMessage("");
      queryClient.invalidateQueries({ queryKey: ["my-feedback"] });
      Alert.alert("Қабылданды", "Сіздің пікіріңіз әкімшілікке сәтті жіберілді.");
    } catch (e: any) {
      Alert.alert("Қате", e.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Пікір немесе ұсыныс жіберу</Text>

        <View style={styles.catRow}>
          {["Жалпы пікір", "Ұсыныс", "Қате туралы"].map((c) => (
            <TouchableOpacity
              key={c}
              style={[
                styles.catBtn,
                {
                  backgroundColor: category === c ? colors.navy : colors.surface,
                  borderColor: category === c ? colors.navy : colors.border,
                },
              ]}
              onPress={() => setCategory(c)}
            >
              <Text style={{ color: category === c ? "#FFF" : colors.text, fontSize: 12, fontWeight: "600" }}>
                {c}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Қызмет сапасын бағалау: {rating} / 5</Text>
        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity key={star} onPress={() => setRating(star)}>
              <Ionicons name={star <= rating ? "star" : "star-outline"} size={24} color={colors.warning} />
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder="Пікіріңізді немесе ұсынысыңызды жазыңыз..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.textArea, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          multiline
          textAlignVertical="top"
        />

        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: colors.navy }]}
          onPress={handleSubmit}
          disabled={sending}
        >
          {sending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 14 }}>Жіберу</Text>
          )}
        </TouchableOpacity>
      </View>

      {user && myFeedback && myFeedback.length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>Менің пікірлерім</Text>
          {myFeedback.map((fb) => (
            <View key={fb.id} style={[styles.fbItem, { borderTopColor: colors.border }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: colors.teal, fontWeight: "700", fontSize: 12 }}>{fb.category}</Text>
                <StatusBadge label={fb.status} color={colors.info} />
              </View>
              <Text style={{ color: colors.text, fontSize: 13, marginTop: 6, lineHeight: 19 }}>{fb.message}</Text>
              {fb.responses.map((r) => (
                <View key={r.id} style={[styles.replyBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={{ color: colors.teal, fontWeight: "700", fontSize: 11, marginBottom: 2 }}>
                    Әкімшілік жауабы:
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 12.5 }}>{r.response_text}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 14, paddingBottom: 36, gap: 12 },
  card: { padding: 15, borderRadius: 10, borderWidth: 1, gap: 10 },
  title: { fontSize: 15, fontWeight: "700" },
  catRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  catBtn: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 6, borderWidth: 1 },
  label: { fontSize: 12.5, fontWeight: "600" },
  starsRow: { flexDirection: "row", gap: 6 },
  textArea: { borderWidth: 1, borderRadius: 8, padding: 12, minHeight: 96, fontSize: 13.5 },
  submitBtn: { paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  fbItem: { paddingTop: 10, borderTopWidth: 1 },
  replyBox: { marginTop: 8, padding: 10, borderRadius: 6, borderWidth: 1 },
});

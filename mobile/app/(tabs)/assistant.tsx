import React, { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "../../src/api/client";
import { BrandHeader } from "../../src/components/BrandHeader";
import { useAppStore } from "../../src/store/useAppStore";
import { darkColors, lightColors } from "../../src/theme/colors";

interface ChatMsg {
  id: string;
  sender: "user" | "assistant";
  content: string;
  isPreliminary?: boolean;
}

const QUICK_QUESTIONS = [
  "Маған банктен хабарласты, не істеуім керек?",
  "Біреу SMS-код сұрап жатыр.",
  "WhatsApp арқылы күмәнді сілтеме келді.",
  "Телефон алаяқтарын қалай тануға болады?",
  "Бейтаныс адам ақша аударуды сұрап жатыр.",
];

export default function AssistantScreen() {
  const theme = useAppStore((s) => s.theme);
  const user = useAppStore((s) => s.user);
  const colors = theme === "dark" ? darkColors : lightColors;

  const [conversationId, setConversationId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      sender: "assistant",
      content:
        "Сәлеметсіз бе. Мен — «Заң мен тәртіп» қоғамдық қауіпсіздік AI кеңесшісімін.\n\nТелефон алаяқтығы, күмәнді хабарламалар және қалалық қауіпсіздік бойынша қадамдық нұсқау бере аламын. Құпия деректерді (SMS-код, карта CVV, құпиясөз) енгізбеңіз.",
    },
  ]);

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || isTyping) return;

    setMessages((prev) => [...prev, { id: String(Date.now()), sender: "user", content }]);
    if (!textToSend) setInput("");
    setIsTyping(true);

    try {
      const res = await apiRequest<{
        conversation_id: number;
        reply: string;
        is_preliminary: boolean;
      }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: content,
          conversation_id: conversationId,
          consent_external_ai: user?.profile?.ai_consent_given ?? false,
        }),
      });
      setConversationId(res.conversation_id);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-ai`,
          sender: "assistant",
          content: res.reply,
          isPreliminary: res.is_preliminary,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-err`, sender: "assistant", content: err.message || "Қате орын алды." },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const clearChat = async () => {
    if (conversationId && user) {
      try {
        await apiRequest(`/ai/chat/${conversationId}`, { method: "DELETE" });
      } catch {
        // ignore
      }
    }
    setConversationId(null);
    setMessages([
      {
        id: "reset",
        sender: "assistant",
        content: "Әңгіме тарихы тазартылды. Жаңа сұрағыңызды қоя аласыз.",
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={["top"]}>
      <BrandHeader
        title="Қауіпсіздік AI көмекшісі"
        subtitle="Киберқауіпсіздік және азаматтық кеңесші"
        rightSlot={
          <TouchableOpacity onPress={clearChat} style={[styles.clearIconBtn, { backgroundColor: colors.navySecondary }]}>
            <Ionicons name="trash-outline" size={16} color="#D9E6F2" />
          </TouchableOpacity>
        }
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={80}
      >
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.chatList}
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.sender === "user"
                  ? [styles.userBubble, { backgroundColor: colors.navy }]
                  : [
                      styles.botBubble,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        borderLeftColor: colors.teal,
                      },
                    ],
              ]}
            >
              {item.sender === "assistant" && (
                <Text style={{ color: colors.teal, fontSize: 10.5, fontWeight: "700", marginBottom: 4, letterSpacing: 0.4 }}>
                  AI КЕҢЕСШІ
                </Text>
              )}
              <Text style={[styles.bubbleText, { color: item.sender === "user" ? "#FFFFFF" : colors.text }]}>
                {item.content}
              </Text>
              {item.isPreliminary && (
                <Text style={{ color: colors.textSecondary, fontSize: 10.5, marginTop: 6 }}>
                  Жергілікті кеңесші режимі • Шұғыл жағдай: 102 / 112
                </Text>
              )}
            </View>
          )}
        />

        {isTyping && (
          <View style={styles.typingRow}>
            <ActivityIndicator size="small" color={colors.teal} />
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Жауап дайындалуда...</Text>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.quickRow}>
          {QUICK_QUESTIONS.map((q) => (
            <TouchableOpacity
              key={q}
              style={[styles.quickChip, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => sendMessage(q)}
            >
              <Text style={{ color: colors.text, fontSize: 11.5, fontWeight: "600" }}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Сұрағыңызды қазақ немесе орыс тілінде жазыңыз..."
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: colors.navy }]}
            onPress={() => sendMessage()}
            disabled={isTyping}
          >
            <Ionicons name="arrow-up" size={19} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  clearIconBtn: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  chatList: { padding: 14, gap: 10 },
  bubble: { maxWidth: "88%", padding: 13, borderRadius: 10 },
  userBubble: { alignSelf: "flex-end" },
  botBubble: { alignSelf: "flex-start", borderWidth: 1, borderLeftWidth: 3 },
  bubbleText: { fontSize: 13.5, lineHeight: 20 },
  typingRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 6 },
  quickRow: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  quickChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 6, borderWidth: 1 },
  inputBar: { flexDirection: "row", alignItems: "flex-end", padding: 10, borderTopWidth: 1, gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    maxHeight: 100,
    fontSize: 13.5,
  },
  sendBtn: { width: 40, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});

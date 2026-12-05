import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { darkColors, lightColors } from "../src/theme/colors";
import { useAppStore } from "../src/store/useAppStore";

const queryClient = new QueryClient();

export default function RootLayout() {
  const theme = useAppStore((s) => s.theme);
  const colors = theme === "dark" ? darkColors : lightColors;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.navy },
            headerTintColor: "#FFFFFF",
            headerTitleStyle: { fontWeight: "700", fontSize: 16 },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="analyzer" options={{ title: "Хабарламаны AI арқылы тексеру" }} />
          <Stack.Screen name="report-new" options={{ title: "Қала қауіпсіздігі туралы хабарлау" }} />
          <Stack.Screen name="auth" options={{ title: "Жүйеге кіру" }} />
          <Stack.Screen name="settings" options={{ title: "Баптаулар" }} />
          <Stack.Screen name="feedback" options={{ title: "Пікір қалдыру" }} />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

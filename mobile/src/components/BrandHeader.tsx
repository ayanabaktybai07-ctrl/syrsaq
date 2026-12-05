import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { darkColors, lightColors } from "../theme/colors";
import { useAppStore } from "../store/useAppStore";

interface Props {
  title?: string;
  subtitle?: string;
  cityTag?: string;
  rightSlot?: React.ReactNode;
}

export function BrandHeader({
  title = "Заң мен тәртіп",
  subtitle = "Қоғамдық қауіпсіздік платформасы",
  cityTag,
  rightSlot,
}: Props) {
  const theme = useAppStore((s) => s.theme);
  const colors = theme === "dark" ? darkColors : lightColors;

  return (
    <View style={[styles.container, { backgroundColor: colors.navy, borderBottomColor: colors.navySecondary }]}>
      <View style={styles.row}>
        <View style={[styles.crest, { backgroundColor: colors.graphite, borderColor: colors.teal }]}>
          <Ionicons name="shield-half-outline" size={20} color="#FFFFFF" />
          <View style={[styles.crestDot, { backgroundColor: colors.teal }]} />
        </View>

        <View style={styles.textWrap}>
          <View style={styles.titleLine}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {cityTag ? (
              <View style={[styles.cityBadge, { backgroundColor: colors.navySecondary, borderColor: "#334E68" }]}>
                <Text style={styles.cityText}>{cityTag}</Text>
              </View>
            ) : null}
          </View>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightSlot ? <View>{rightSlot}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  crest: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  crestDot: {
    position: "absolute",
    bottom: 4,
    right: 4,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  textWrap: {
    flex: 1,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  subtitle: {
    color: "#A3B8CC",
    fontSize: 12,
    marginTop: 2,
    letterSpacing: 0.1,
  },
  cityBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  cityText: {
    color: "#D9E6F2",
    fontSize: 10.5,
    fontWeight: "600",
  },
});

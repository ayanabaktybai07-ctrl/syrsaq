import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AppColors } from "../theme/colors";

export function StatusBadge({
  label,
  color,
  subtle = true,
}: {
  label: string;
  color: string;
  subtle?: boolean;
}) {
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: subtle ? `${color}16` : color,
          borderColor: subtle ? `${color}45` : color,
        },
      ]}
    >
      <Text style={[styles.badgeText, { color: subtle ? color : "#FFFFFF" }]}>{label}</Text>
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  colors,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  colors: AppColors;
}) {
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity onPress={onAction} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={[styles.sectionAction, { color: colors.teal }]}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.15,
  },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  sectionAction: {
    fontSize: 12.5,
    fontWeight: "600",
  },
});

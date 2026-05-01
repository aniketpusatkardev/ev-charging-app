import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import { theme } from "./theme";

type BtnProps = {
  title: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  icon?: React.ReactNode;
  style?: any;
};

export function Button({ title, onPress, variant = "primary", loading, disabled, testID, icon, style }: BtnProps) {
  const map = {
    primary: { bg: theme.colors.primary, fg: "#001107", border: "transparent" },
    secondary: { bg: theme.colors.elevated, fg: theme.colors.primary, border: theme.colors.borderSubtle },
    outline: { bg: "transparent", fg: theme.colors.primary, border: theme.colors.primary },
    ghost: { bg: "transparent", fg: theme.colors.textPrimary, border: "transparent" },
    danger: { bg: theme.colors.error, fg: "#fff", border: "transparent" },
  }[variant];
  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.85}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.btn,
        { backgroundColor: map.bg, borderColor: map.border, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={map.fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <View style={{ marginRight: 8 }}>{icon}</View> : null}
          <Text style={[styles.text, { color: map.fg }]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export function Card({ children, style, testID }: any) {
  return <View testID={testID} style={[styles.card, style]}>{children}</View>;
}

export function Chip({ label, active, onPress, testID }: { label: string; active?: boolean; onPress?: () => void; testID?: string }) {
  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: active ? theme.colors.primary : theme.colors.elevated,
          borderColor: active ? theme.colors.primary : theme.colors.borderSubtle }
      ]}
    >
      <Text style={[styles.chipText, { color: active ? "#001107" : theme.colors.textPrimary, fontWeight: active ? "700" : "500" }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; fg: string; label: string }> = {
    under_review: { bg: "#3a2e00", fg: theme.colors.warning, label: "Under Review" },
    approved: { bg: "#003f1a", fg: theme.colors.success, label: "Approved" },
    rejected: { bg: "#3a0a07", fg: theme.colors.error, label: "Rejected" },
    confirmed: { bg: "#003f1a", fg: theme.colors.success, label: "Confirmed" },
    completed: { bg: "#0a1a2e", fg: theme.colors.info, label: "Completed" },
    active: { bg: "#003f1a", fg: theme.colors.success, label: "Active" },
    paid: { bg: "#003f1a", fg: theme.colors.success, label: "Paid" },
    processing: { bg: "#3a2e00", fg: theme.colors.warning, label: "Processing" },
    initiated: { bg: "#2a2a2a", fg: theme.colors.textSecondary, label: "Initiated" },
  };
  const m = map[status] || { bg: "#2a2a2a", fg: theme.colors.textSecondary, label: status };
  return (
    <View style={{ backgroundColor: m.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" }}>
      <Text style={{ color: m.fg, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 }}>{m.label.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 52,
    borderRadius: theme.radius.full,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  row: { flexDirection: "row", alignItems: "center" },
  text: { fontSize: 16, fontWeight: "700", letterSpacing: 0.3 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
  },
  chipText: { fontSize: 13 },
});

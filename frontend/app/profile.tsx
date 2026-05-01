import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../src/auth";
import { theme } from "../src/theme";

export default function Profile() {
  const router = useRouter();
  const { user, logout, setRole } = useAuth();

  const Row = ({ icon, label, onPress, testID }: any) => (
    <TouchableOpacity style={styles.row} onPress={onPress} testID={testID}>
      <View style={styles.rowIcon}><Ionicons name={icon} size={20} color={theme.colors.primary} /></View>
      <Text style={styles.rowLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="chevron-back" size={22} color="#fff" /></TouchableOpacity>
        <Text style={styles.title}>Profile</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={styles.userCard}>
          {user?.picture ? <Image source={{ uri: user.picture }} style={{ width: 64, height: 64, borderRadius: 32 }} /> :
            <View style={styles.avatar}><Text style={{ color: "#001107", fontWeight: "800", fontSize: 22 }}>{user?.name?.[0] || "U"}</Text></View>}
          <View style={{ marginLeft: 14, flex: 1 }}>
            <Text style={styles.name}>{user?.name}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.roleTag}><Text style={styles.roleTagText}>{(user?.role || "").toUpperCase()}</Text></View>
          </View>
        </View>

        <Text style={styles.section}>ACCOUNT</Text>
        <Row icon="time-outline" label="Charging history" onPress={() => router.push("/history")} testID="profile-history" />
        <Row icon="card-outline" label="Payment methods" />
        <Row icon="car-outline" label="My vehicles" />

        <Text style={styles.section}>SWITCH ROLE</Text>
        {user?.role !== "partner" && (
          <Row icon="business-outline" label="Become a host partner" onPress={async () => { await setRole("partner"); router.replace("/partner/dashboard"); }} testID="switch-to-partner" />
        )}
        {user?.role !== "customer" && (
          <Row icon="car-sport-outline" label="Switch to customer" onPress={async () => { await setRole("customer"); router.replace("/home"); }} testID="switch-to-customer" />
        )}

        <Text style={styles.section}>SUPPORT</Text>
        <Row icon="help-circle-outline" label="Help center" />
        <Row icon="mail-outline" label="Contact support" />
        <Row icon="document-text-outline" label="Terms & privacy" />

        <TouchableOpacity style={styles.logout} onPress={async () => { await logout(); router.replace("/"); }} testID="logout-btn">
          <Ionicons name="log-out-outline" size={18} color={theme.colors.error} />
          <Text style={{ color: theme.colors.error, fontWeight: "700", marginLeft: 8 }}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center" },
  title: { color: "#fff", fontSize: 20, fontWeight: "800" },
  userCard: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  name: { color: "#fff", fontSize: 18, fontWeight: "800" },
  email: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 2 },
  roleTag: { alignSelf: "flex-start", backgroundColor: "#003f1a", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, marginTop: 6 },
  roleTagText: { color: theme.colors.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  section: { color: theme.colors.textTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 24, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: theme.colors.borderSubtle, marginBottom: 8 },
  rowIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", marginRight: 12 },
  rowLabel: { color: "#fff", fontSize: 14, flex: 1, fontWeight: "500" },
  logout: { flexDirection: "row", alignItems: "center", justifyContent: "center", padding: 18, marginTop: 24 },
});

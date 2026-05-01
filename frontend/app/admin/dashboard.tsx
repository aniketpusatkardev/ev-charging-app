import React, { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, useAuth } from "../../src/auth";
import { theme } from "../../src/theme";
import { Button, Card, StatusBadge } from "../../src/ui";

export default function AdminDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState<any>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [active, setActive] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [a, p, s] = await Promise.all([api("/api/admin/analytics"), api("/api/admin/applications"), api("/api/admin/active-sessions")]);
    setAnalytics(a); setApps(p); setActive(s);
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const decide = async (id: string, status: "approved" | "rejected") => {
    await api(`/api/admin/applications/${id}/decision`, { method: "POST", body: JSON.stringify({ status }) });
    await load();
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={theme.colors.primary} size="large" /></View>;
  const pendingApps = apps.filter(a => a.status === "under_review");

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={styles.logoBox}><Ionicons name="shield-checkmark" size={18} color="#001107" /></View>
          <Text style={styles.brand}>VoltGo · Admin</Text>
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={() => router.push("/profile")}><Ionicons name="person-circle-outline" size={28} color="#fff" /></TouchableOpacity>
        </View>
        <Text style={styles.hello}>{user?.name}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.colors.primary} />}>

        <View style={styles.kpiGrid}>
          <KPI label="Revenue" value={`₹${(analytics?.revenue || 0).toFixed(0)}`} icon="cash" accent />
          <KPI label="Sessions" value={String(analytics?.sessions || 0)} icon="flash" />
          <KPI label="Users" value={String(analytics?.users || 0)} icon="people" />
          <KPI label="Stations" value={String(analytics?.stations || 0)} icon="business" />
          <KPI label="Live now" value={String(analytics?.active_sessions || 0)} icon="pulse" accent />
          <KPI label="Pending" value={String(analytics?.pending_applications || 0)} icon="hourglass" warn />
        </View>

        <Text style={styles.section}>PENDING APPLICATIONS ({pendingApps.length})</Text>
        {pendingApps.length === 0 ? (
          <Card><Text style={{ color: theme.colors.textSecondary, textAlign: "center", padding: 18 }}>All caught up ✨</Text></Card>
        ) : pendingApps.map(a => (
          <Card key={a.application_id} style={{ marginBottom: 10 }} testID={`admin-app-${a.application_id}`}>
            <View>
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>{a.property_name}</Text>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 }}>{a.address}</Text>
              <View style={{ flexDirection: "row", gap: 14, marginTop: 8 }}>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>🅿️ {a.parking_capacity} spots</Text>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>⚡ {a.power_kw} kW</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
                <Button title="Reject" variant="secondary" onPress={() => decide(a.application_id, "rejected")} style={{ flex: 1 }} testID={`reject-${a.application_id}`} />
                <Button title="Approve" onPress={() => decide(a.application_id, "approved")} style={{ flex: 1 }} testID={`approve-${a.application_id}`} />
              </View>
            </View>
          </Card>
        ))}

        <Text style={styles.section}>LIVE SESSIONS</Text>
        {active.length === 0 ? (
          <Card><Text style={{ color: theme.colors.textSecondary, textAlign: "center", padding: 18 }}>No active sessions.</Text></Card>
        ) : active.map((s: any) => (
          <Card key={s.session_id} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary, marginRight: 12 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#fff", fontWeight: "700" }}>{s.user_name}</Text>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>{s.station_name}</Text>
              </View>
              <Text style={{ color: theme.colors.primary, fontWeight: "800" }}>LIVE</Text>
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function KPI({ label, value, icon, accent, warn }: any) {
  return (
    <View style={[styles.kpi, accent && { borderColor: theme.colors.primary }]}>
      <Ionicons name={icon} size={18} color={warn ? theme.colors.warning : theme.colors.primary} />
      <Text style={styles.kpiLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.kpiVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.bg },
  header: { padding: 20, paddingBottom: 10 },
  logoBox: { width: 32, height: 32, borderRadius: 8, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  brand: { color: "#fff", fontWeight: "800", marginLeft: 10, fontSize: 15 },
  hello: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 10 },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { width: "31%", backgroundColor: theme.colors.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  kpiLabel: { color: theme.colors.textTertiary, fontSize: 10, letterSpacing: 1.5, fontWeight: "800", marginTop: 8 },
  kpiVal: { color: "#fff", fontSize: 20, fontWeight: "900", marginTop: 2, letterSpacing: -0.5 },
  section: { color: theme.colors.textTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 24, marginBottom: 10 },
});

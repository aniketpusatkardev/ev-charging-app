import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, ImageBackground } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, useAuth } from "../../src/auth";
import { theme } from "../../src/theme";
import { Button, Card, StatusBadge } from "../../src/ui";

export default function PartnerDashboard() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [dash, setDash] = useState<any>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api("/api/partner/dashboard"), api("/api/partner/status")])
      .then(([d, a]) => { setDash(d); setApps(a); })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <View style={styles.center}><ActivityIndicator color={theme.colors.primary} size="large" /></View>;
  const maxEarn = Math.max(1, ...((dash?.weekly || []).map((w: any) => w.earnings)));

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <ImageBackground
        source={{ uri: "https://images.unsplash.com/photo-1764228516476-cbd01c414f12?w=1400" }}
        style={styles.header}
        imageStyle={{ opacity: 0.25 }}
      >
        <View style={StyleSheet.absoluteFillObject} />
        <View style={styles.headerInner}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={styles.logoBox}><Ionicons name="flash" size={18} color="#001107" /></View>
            <Text style={styles.brand}>VoltGo · Partner</Text>
            <View style={{ flex: 1 }} />
            <TouchableOpacity onPress={() => router.push("/profile")} testID="partner-profile-btn"><Ionicons name="person-circle-outline" size={28} color="#fff" /></TouchableOpacity>
          </View>
          <Text style={styles.hello}>Hi {user?.name?.split(" ")[0] || "Partner"} 👋</Text>
          <Text style={styles.earnLabel}>TOTAL EARNINGS</Text>
          <Text style={styles.earnVal}>₹{(dash?.total_earnings || 0).toLocaleString()}</Text>
          <Text style={styles.earnSub}>{dash?.total_sessions || 0} sessions · {(dash?.total_kwh || 0).toFixed(1)} kWh delivered</Text>
        </View>
      </ImageBackground>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TouchableOpacity style={styles.quickTile} onPress={() => router.push("/partner/onboarding")} testID="partner-add-btn">
            <View style={styles.qi}><Ionicons name="add-circle" size={24} color={theme.colors.primary} /></View>
            <Text style={styles.qTitle}>Add location</Text>
            <Text style={styles.qSub}>List a new site</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickTile} onPress={() => router.push("/partner/payouts")} testID="partner-payouts-btn">
            <View style={styles.qi}><Ionicons name="wallet" size={24} color={theme.colors.primary} /></View>
            <Text style={styles.qTitle}>Payouts</Text>
            <Text style={styles.qSub}>Request & history</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.section}>WEEKLY EARNINGS</Text>
        <Card style={{ padding: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", height: 120, gap: 8 }}>
            {(dash?.weekly || []).map((w: any, i: number) => {
              const h = Math.max(6, (w.earnings / maxEarn) * 110);
              return (
                <View key={i} style={{ flex: 1, alignItems: "center" }}>
                  <View style={{ width: "70%", height: h, backgroundColor: theme.colors.primary, borderRadius: 6, opacity: 0.35 + (w.earnings/maxEarn)*0.65 }} />
                  <Text style={{ color: theme.colors.textTertiary, fontSize: 10, marginTop: 6 }}>{w.date.slice(5)}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        <Text style={styles.section}>YOUR LOCATIONS</Text>
        {apps.length === 0 ? (
          <Card>
            <View style={{ alignItems: "center", padding: 20 }}>
              <Ionicons name="business-outline" size={40} color={theme.colors.textSecondary} />
              <Text style={{ color: "#fff", fontWeight: "700", marginTop: 12 }}>No locations yet</Text>
              <Text style={{ color: theme.colors.textSecondary, textAlign: "center", marginTop: 4 }}>List your first charging location to start earning.</Text>
              <View style={{ height: 14 }} />
              <Button title="Add a location" onPress={() => router.push("/partner/onboarding")} testID="empty-add-btn" />
            </View>
          </Card>
        ) : apps.map((a: any) => (
          <Card key={a.application_id} style={{ marginBottom: 10 }} testID={`partner-app-${a.application_id}`}>
            <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>{a.property_name}</Text>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 }}>{a.address}</Text>
                <View style={{ flexDirection: "row", gap: 14, marginTop: 10 }}>
                  <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>🅿️ {a.parking_capacity}</Text>
                  <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>⚡ {a.power_kw} kW</Text>
                </View>
              </View>
              <StatusBadge status={a.status} />
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.bg },
  header: { backgroundColor: "#041a0c" },
  headerInner: { padding: 20 },
  logoBox: { width: 32, height: 32, borderRadius: 8, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  brand: { color: "#fff", fontWeight: "800", marginLeft: 10, fontSize: 15 },
  hello: { color: theme.colors.textSecondary, fontSize: 14, marginTop: 18 },
  earnLabel: { color: theme.colors.textTertiary, fontSize: 11, letterSpacing: 2, fontWeight: "800", marginTop: 16 },
  earnVal: { color: "#fff", fontSize: 44, fontWeight: "900", letterSpacing: -1.5, marginTop: 4 },
  earnSub: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 6 },
  quickTile: { flex: 1, backgroundColor: theme.colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  qi: { width: 44, height: 44, borderRadius: 12, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  qTitle: { color: "#fff", fontWeight: "700", fontSize: 15 },
  qSub: { color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 },
  section: { color: theme.colors.textTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 24, marginBottom: 10 },
});

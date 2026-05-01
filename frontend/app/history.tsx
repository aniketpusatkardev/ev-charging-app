import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Platform, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, getToken } from "../src/auth";
import { theme } from "../src/theme";
import { Card, StatusBadge, Button } from "../src/ui";

const API = process.env.EXPO_PUBLIC_BACKEND_URL as string;

export default function History() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { api("/api/history").then(setItems).finally(() => setLoading(false)); }, []);

  const downloadInvoice = async (sid: string) => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      // Fetch with auth, open as blob (cookies + bearer both work)
      try {
        const t = getToken();
        const res = await fetch(`${API}/api/invoice/${sid}`, {
          credentials: "include",
          headers: t ? { Authorization: `Bearer ${t}` } : {},
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
      } catch (e: any) {
        window.alert(`Could not open invoice: ${e.message}`);
      }
    } else {
      Alert.alert("Invoice", `Invoice URL: ${API}/api/invoice/${sid}`);
    }
  };

  const payFor = async (sid: string) => {
    try {
      const origin = Platform.OS === "web" ? window.location.origin : process.env.EXPO_PUBLIC_BACKEND_URL!;
      const res = await api("/api/payments/checkout", {
        method: "POST", body: JSON.stringify({ charging_session_id: sid, origin_url: origin }),
      });
      if (Platform.OS === "web" && res?.url) window.location.href = res.url;
      else Alert.alert("Open", res?.url || "no url");
    } catch (e: any) {
      if (Platform.OS === "web") window.alert(e.message); else Alert.alert("Error", e.message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="chevron-back" size={22} color="#fff" /></TouchableOpacity>
        <Text style={styles.title}>History</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {loading ? <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 40 }} /> :
         items.length === 0 ? (
          <Card>
            <View style={{ alignItems: "center", padding: 20 }}>
              <Ionicons name="document-text-outline" size={40} color={theme.colors.textSecondary} />
              <Text style={{ color: "#fff", fontWeight: "700", marginTop: 12 }}>No sessions yet</Text>
              <Text style={{ color: theme.colors.textSecondary, marginTop: 4, textAlign: "center" }}>Your charging history will show up here.</Text>
              <View style={{ height: 14 }} />
              <Button title="Find a charger" onPress={() => router.replace("/home")} />
            </View>
          </Card>
        ) : items.map(it => (
          <View key={it.session_id} style={styles.item} testID={`history-item-${it.session_id}`}>
            <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
              <View style={styles.plug}><Ionicons name="flash" size={20} color={theme.colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{it.station_name}</Text>
                <Text style={styles.itemSub}>{it.station_address}</Text>
                <View style={{ height: 8 }} />
                <StatusBadge status={it.status} />
              </View>
              <Text style={styles.price}>₹{(it.cost || 0).toFixed(2)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.meta}>{(it.kwh_used || 0).toFixed(1)} kWh</Text>
              <Text style={styles.metaDot}>•</Text>
              <Text style={styles.meta}>₹{it.price_per_kwh}/kWh</Text>
              <Text style={styles.metaDot}>•</Text>
              <Text style={styles.meta}>{(it.started_at || "").toString().slice(0, 10)}</Text>
            </View>
            <View style={{ flexDirection: "row", marginTop: 12, gap: 8 }}>
              {it.status === "completed" && (
                <Button title="Pay now" onPress={() => payFor(it.session_id)} style={{ flex: 1 }} testID={`history-pay-${it.session_id}`} />
              )}
              <Button
                title="Invoice"
                variant="secondary"
                onPress={() => downloadInvoice(it.session_id)}
                style={{ flex: 1 }}
                testID={`history-invoice-${it.session_id}`}
              />
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center" },
  title: { color: "#fff", fontSize: 20, fontWeight: "800" },
  item: { backgroundColor: theme.colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.colors.borderSubtle, marginBottom: 12 },
  plug: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", marginRight: 12 },
  itemTitle: { color: "#fff", fontWeight: "700", fontSize: 15 },
  itemSub: { color: theme.colors.textSecondary, fontSize: 12 },
  price: { color: theme.colors.primary, fontWeight: "800", fontSize: 18 },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 10, gap: 6 },
  meta: { color: theme.colors.textSecondary, fontSize: 12 },
  metaDot: { color: theme.colors.textTertiary },
});

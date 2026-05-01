import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, Platform, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import { api } from "../../src/auth";
import { theme } from "../../src/theme";
import { Button } from "../../src/ui";

export default function Charging() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [stopping, setStopping] = useState(false);
  const [paying, setPaying] = useState(false);
  const poll = useRef<any>(null);

  useEffect(() => {
    const tick = async () => {
      try {
        const s = await api(`/api/charging/${id}`);
        setSession(s);
        setLoading(false);
      } catch { setLoading(false); }
    };
    tick();
    poll.current = setInterval(tick, 2000);
    return () => poll.current && clearInterval(poll.current);
  }, [id]);

  const stop = async () => {
    setStopping(true);
    try {
      const s = await api(`/api/charging/${id}/stop`, { method: "POST" });
      setSession(s);
      if (poll.current) clearInterval(poll.current);
    } finally { setStopping(false); }
  };

  const pay = async () => {
    setPaying(true);
    try {
      const origin = Platform.OS === "web" ? window.location.origin : process.env.EXPO_PUBLIC_BACKEND_URL!;
      const res = await api("/api/payments/checkout", {
        method: "POST",
        body: JSON.stringify({ charging_session_id: id, origin_url: origin }),
      });
      if (Platform.OS === "web" && res?.url) {
        window.location.href = res.url;
      } else {
        Alert.alert("Open payment", res?.url || "no url");
      }
    } catch (e: any) {
      if (Platform.OS === "web") window.alert(e.message); else Alert.alert("Error", e.message);
    } finally { setPaying(false); }
  };

  if (loading || !session) {
    return <View style={styles.center}><ActivityIndicator color={theme.colors.primary} size="large" /></View>;
  }

  const isActive = session.status === "active";
  const isPaid = session.status === "paid";
  const targetKwh = 40;
  const pct = Math.min(1, (session.kwh_used || 0) / targetKwh);
  const elapsed = session.elapsed_seconds || 0;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.replace("/home")} testID="charging-back-btn">
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>{isActive ? "Live Charging" : isPaid ? "Paid" : "Session ended"}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.center}>
        <ProgressRing pct={pct} active={isActive}>
          <Text style={styles.bigKwh}>{(session.kwh_used || 0).toFixed(1)}</Text>
          <Text style={styles.kwhLabel}>kWh</Text>
          <View style={{ height: 12 }} />
          <View style={[styles.statusDot, { backgroundColor: isActive ? theme.colors.primary : isPaid ? theme.colors.info : theme.colors.warning }]} />
          <Text style={{ color: theme.colors.textSecondary, marginTop: 6, fontSize: 12, fontWeight: "700", letterSpacing: 1.5 }}>
            {isActive ? "CHARGING" : isPaid ? "PAYMENT RECEIVED" : "TAP TO PAY"}
          </Text>
        </ProgressRing>
      </View>

      <View style={styles.cards}>
        <Stat label="Time" value={`${mm}:${ss}`} icon="time-outline" />
        <Stat label="Cost" value={`₹${(session.cost || 0).toFixed(2)}`} icon="cash-outline" />
        <Stat label="Rate" value={`₹${session.price_per_kwh}/kWh`} icon="flash-outline" />
      </View>

      <View style={styles.bottom}>
        {isActive ? (
          <Button testID="stop-charging-btn" title={stopping ? "Stopping…" : "Stop charging"} variant="danger" loading={stopping} onPress={stop} />
        ) : isPaid ? (
          <Button testID="back-home-btn" title="Back to home" onPress={() => router.replace("/home")} />
        ) : (
          <>
            <Button testID="pay-btn" title={`Pay ₹${(session.cost || 0).toFixed(2)}`} loading={paying} onPress={pay} />
            <View style={{ height: 10 }} />
            <Button title="Back to home" variant="ghost" onPress={() => router.replace("/home")} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

function ProgressRing({ pct, active, children }: { pct: number; active: boolean; children: React.ReactNode }) {
  const size = 260, stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={size/2} cy={size/2} r={r} stroke={theme.colors.elevated} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size/2} cy={size/2} r={r}
          stroke={active ? theme.colors.primary : theme.colors.info}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          strokeDashoffset={c / 4}
          fill="none"
          transform={`rotate(-90 ${size/2} ${size/2})`}
        />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>{children}</View>
    </View>
  );
}

function Stat({ label, value, icon }: any) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={16} color={theme.colors.primary} />
      <Text style={{ color: theme.colors.textSecondary, fontSize: 11, marginTop: 6, letterSpacing: 1 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 2 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center" },
  topTitle: { color: "#fff", fontSize: 16, fontWeight: "700" },
  bigKwh: { color: "#fff", fontSize: 72, fontWeight: "900", letterSpacing: -3 },
  kwhLabel: { color: theme.colors.textSecondary, fontSize: 16, marginTop: -4 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  cards: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: theme.colors.surface, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  bottom: { padding: 16 },
});

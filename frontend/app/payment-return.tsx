import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/auth";
import { theme } from "../src/theme";
import { Button } from "../src/ui";

export default function PaymentReturn() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "paid" | "cancelled" | "failed" | "expired">("checking");
  const [attempts, setAttempts] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") { router.replace("/home"); return; }
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    const cancelled = params.get("cancelled");
    if (cancelled) { setStatus("cancelled"); return; }
    if (!sessionId) { router.replace("/home"); return; }

    const poll = async (n: number) => {
      if (done.current) return;
      if (n >= 6) { setStatus("failed"); return; }
      try {
        const r = await api(`/api/payments/status/${sessionId}`);
        setAttempts(n + 1);
        if (r.payment_status === "paid") { done.current = true; setStatus("paid"); return; }
        if (r.status === "expired") { setStatus("expired"); return; }
      } catch {}
      setTimeout(() => poll(n + 1), 2000);
    };
    poll(0);
  }, [router]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.center}>
        {status === "checking" ? (
          <>
            <ActivityIndicator color={theme.colors.primary} size="large" />
            <Text style={styles.title}>Confirming your payment…</Text>
            <Text style={styles.sub}>Attempt {attempts}/6</Text>
          </>
        ) : status === "paid" ? (
          <>
            <View style={[styles.bigIcon, { backgroundColor: "#003f1a" }]}><Ionicons name="checkmark" size={54} color={theme.colors.primary} /></View>
            <Text style={styles.title}>Payment successful</Text>
            <Text style={styles.sub}>Your receipt has been sent to your email.</Text>
            <View style={{ height: 24 }} />
            <Button title="Back to home" onPress={() => router.replace("/home")} style={{ minWidth: 220 }} testID="payment-home-btn" />
            <View style={{ height: 8 }} />
            <Button title="View history" variant="ghost" onPress={() => router.replace("/history")} />
          </>
        ) : status === "cancelled" ? (
          <>
            <View style={[styles.bigIcon, { backgroundColor: "#3a2e00" }]}><Ionicons name="close" size={54} color={theme.colors.warning} /></View>
            <Text style={styles.title}>Payment cancelled</Text>
            <Text style={styles.sub}>You can pay again from history.</Text>
            <View style={{ height: 24 }} />
            <Button title="Back to home" onPress={() => router.replace("/home")} style={{ minWidth: 220 }} />
          </>
        ) : (
          <>
            <View style={[styles.bigIcon, { backgroundColor: "#3a0a07" }]}><Ionicons name="alert" size={54} color={theme.colors.error} /></View>
            <Text style={styles.title}>Payment {status}</Text>
            <Text style={styles.sub}>Please try again later.</Text>
            <View style={{ height: 24 }} />
            <Button title="Back to home" onPress={() => router.replace("/home")} style={{ minWidth: 220 }} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  bigIcon: { width: 100, height: 100, borderRadius: 50, alignItems: "center", justifyContent: "center", marginBottom: 20 },
  title: { color: "#fff", fontSize: 24, fontWeight: "800", marginTop: 16, textAlign: "center" },
  sub: { color: theme.colors.textSecondary, fontSize: 14, marginTop: 6, textAlign: "center" },
});

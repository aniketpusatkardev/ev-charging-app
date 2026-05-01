import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Platform, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../src/auth";
import { theme } from "../../src/theme";
import { Button, Card, StatusBadge } from "../../src/ui";

export default function Payouts() {
  const router = useRouter();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [bank, setBank] = useState("HDFC Bank");
  const [last4, setLast4] = useState("4521");
  const [submitting, setSubmitting] = useState(false);

  const load = () => api("/api/partner/payouts").then(setList).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const req = async () => {
    if (!amount) return;
    setSubmitting(true);
    try {
      await api("/api/partner/payouts", { method: "POST", body: JSON.stringify({ amount: parseFloat(amount), bank_name: bank, account_last4: last4 }) });
      setAmount(""); await load();
      if (Platform.OS === "web") window.alert("Payout requested. Funds arrive in 2-3 days.");
      else Alert.alert("Requested", "Funds arrive in 2-3 days.");
    } catch (e: any) { if (Platform.OS === "web") window.alert(e.message); else Alert.alert("Error", e.message); }
    finally { setSubmitting(false); }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><Ionicons name="chevron-back" size={22} color="#fff" /></TouchableOpacity>
        <Text style={styles.title}>Payouts</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Card>
          <Text style={{ color: theme.colors.textTertiary, fontSize: 11, letterSpacing: 2, fontWeight: "800" }}>REQUEST PAYOUT</Text>
          <View style={{ height: 12 }} />
          <Text style={styles.lbl}>Amount (₹)</Text>
          <TextInput testID="payout-amount" style={styles.input} keyboardType="numeric" placeholder="1000" placeholderTextColor={theme.colors.textTertiary} value={amount} onChangeText={setAmount} />
          <Text style={styles.lbl}>Bank</Text>
          <TextInput style={styles.input} value={bank} onChangeText={setBank} placeholderTextColor={theme.colors.textTertiary} />
          <Text style={styles.lbl}>Account last 4</Text>
          <TextInput style={styles.input} value={last4} onChangeText={setLast4} placeholderTextColor={theme.colors.textTertiary} />
          <View style={{ height: 14 }} />
          <Button testID="payout-request-btn" title="Request payout" onPress={req} loading={submitting} disabled={!amount} />
        </Card>

        <Text style={styles.section}>HISTORY</Text>
        {loading ? <ActivityIndicator color={theme.colors.primary} /> :
          list.length === 0 ? (
            <Card><Text style={{ color: theme.colors.textSecondary, textAlign: "center", padding: 18 }}>No payouts yet.</Text></Card>
          ) : list.map(p => (
            <Card key={p.payout_id} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", marginRight: 12 }}>
                  <Ionicons name="arrow-down" size={18} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: "#fff", fontWeight: "700" }}>₹{p.amount}</Text>
                  <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>{p.bank_name} ·••{p.account_last4}</Text>
                </View>
                <StatusBadge status={p.status} />
              </View>
            </Card>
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
  lbl: { color: theme.colors.textSecondary, fontSize: 12, marginTop: 10, marginBottom: 6 },
  input: { backgroundColor: theme.colors.elevated, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: "#fff", borderWidth: 1, borderColor: theme.colors.borderSubtle, outlineStyle: "none" as any },
  section: { color: theme.colors.textTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 24, marginBottom: 10 },
});

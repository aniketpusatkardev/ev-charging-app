import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Platform, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../src/auth";
import { theme } from "../../src/theme";
import { Button } from "../../src/ui";

export default function PartnerOnboarding() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [data, setData] = useState({
    property_name: "", address: "", latitude: 19.076, longitude: 72.8777,
    parking_capacity: 4, power_kw: 50,
  });
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    setSubmitting(true);
    try {
      await api("/api/partner/apply", { method: "POST", body: JSON.stringify(data) });
      if (Platform.OS === "web") window.alert("Application submitted! You'll hear back within 48h.");
      else Alert.alert("Submitted", "You'll hear back within 48h.");
      router.replace("/partner/dashboard");
    } catch (e: any) {
      if (Platform.OS === "web") window.alert(e.message); else Alert.alert("Error", e.message);
    } finally { setSubmitting(false); }
  };

  const canNext =
    (step === 0 && data.property_name.trim() && data.address.trim()) ||
    (step === 1) ||
    (step === 2 && data.parking_capacity > 0 && data.power_kw > 0);

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => (step > 0 ? setStep(step - 1) : router.back())} style={styles.iconBtn}><Ionicons name="chevron-back" size={22} color="#fff" /></TouchableOpacity>
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${((step + 1) / 3) * 100}%` }]} />
          </View>
        </View>
        <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>{step + 1}/3</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
        {step === 0 && (
          <>
            <Text style={styles.title}>Tell us about your property</Text>
            <Text style={styles.sub}>We&apos;ll show this to drivers after approval.</Text>
            <View style={{ height: 24 }} />
            <Label text="PROPERTY NAME" />
            <TextInput testID="onb-name" style={styles.input} placeholder="e.g. Skyline Mall, Bandra" placeholderTextColor={theme.colors.textTertiary} value={data.property_name} onChangeText={t => setData({ ...data, property_name: t })} />
            <Label text="FULL ADDRESS" />
            <TextInput testID="onb-address" style={[styles.input, { height: 80 }]} multiline placeholder="Street, area, city, pincode" placeholderTextColor={theme.colors.textTertiary} value={data.address} onChangeText={t => setData({ ...data, address: t })} />
          </>
        )}
        {step === 1 && (
          <>
            <Text style={styles.title}>Pin your location</Text>
            <Text style={styles.sub}>Tap the map to drop a precise pin.</Text>
            <View style={styles.mapMock}>
              <Ionicons name="location" size={40} color={theme.colors.primary} />
              <Text style={{ color: "#fff", fontWeight: "700", marginTop: 8 }}>{data.latitude.toFixed(4)}, {data.longitude.toFixed(4)}</Text>
              <Text style={{ color: theme.colors.textSecondary, marginTop: 4, fontSize: 12 }}>Mumbai · India</Text>
            </View>
            <Text style={styles.sub}>Upload up to 6 photos of the location:</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {[0,1,2,3,4,5].map(i => (
                <View key={i} style={styles.upload}><Ionicons name="add" size={24} color={theme.colors.textSecondary} /></View>
              ))}
            </View>
          </>
        )}
        {step === 2 && (
          <>
            <Text style={styles.title}>Capacity & power</Text>
            <Text style={styles.sub}>Help us size the right charger for your site.</Text>
            <View style={{ height: 24 }} />
            <Label text="PARKING SPOTS AVAILABLE" />
            <TextInput testID="onb-capacity" style={styles.input} keyboardType="numeric" placeholder="4" placeholderTextColor={theme.colors.textTertiary} value={String(data.parking_capacity)} onChangeText={t => setData({ ...data, parking_capacity: parseInt(t || "0") || 0 })} />
            <Label text="AVAILABLE POWER (kW)" />
            <TextInput testID="onb-power" style={styles.input} keyboardType="numeric" placeholder="50" placeholderTextColor={theme.colors.textTertiary} value={String(data.power_kw)} onChangeText={t => setData({ ...data, power_kw: parseFloat(t || "0") || 0 })} />
            <View style={styles.estimate}>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>EST. MONTHLY EARNINGS</Text>
              <Text style={{ color: theme.colors.primary, fontSize: 32, fontWeight: "900", marginTop: 4 }}>
                ₹{Math.round(data.parking_capacity * data.power_kw * 12).toLocaleString()}
              </Text>
              <Text style={{ color: theme.colors.textTertiary, fontSize: 11, marginTop: 2 }}>Based on avg utilization · 70% revenue share</Text>
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.ctaBar}>
        {step < 2 ? (
          <Button testID="onb-next" title="Continue" disabled={!canNext} onPress={() => setStep(step + 1)} />
        ) : (
          <Button testID="onb-submit" title="Submit application" loading={submitting} disabled={!canNext} onPress={submit} />
        )}
      </View>
    </SafeAreaView>
  );
}
function Label({ text }: { text: string }) { return <Text style={{ color: theme.colors.textTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 20, marginBottom: 8 }}>{text}</Text>; }

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flexDirection: "row", alignItems: "center", padding: 16 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center" },
  progressTrack: { height: 4, backgroundColor: theme.colors.elevated, borderRadius: 2, overflow: "hidden" },
  progressFill: { height: 4, backgroundColor: theme.colors.primary, borderRadius: 2 },
  title: { color: "#fff", fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  sub: { color: theme.colors.textSecondary, fontSize: 14, marginTop: 8 },
  input: { backgroundColor: theme.colors.elevated, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, color: "#fff", fontSize: 15, borderWidth: 1, borderColor: theme.colors.borderSubtle, outlineStyle: "none" as any },
  mapMock: { height: 200, borderRadius: 20, backgroundColor: "#0b1f14", alignItems: "center", justifyContent: "center", marginTop: 20, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  upload: { width: 90, height: 90, borderRadius: 12, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.borderSubtle, borderStyle: "dashed" },
  estimate: { marginTop: 24, padding: 18, backgroundColor: theme.colors.elevated, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.primary },
  ctaBar: { position: "absolute", bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 28, backgroundColor: theme.colors.bg, borderTopWidth: 1, borderTopColor: theme.colors.borderSubtle },
});

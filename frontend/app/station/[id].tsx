import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, ActivityIndicator, Alert, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../src/auth";
import { theme } from "../../src/theme";
import { Button } from "../../src/ui";

export default function StationDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [station, setStation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    api(`/api/stations/${id}`).then(setStation).finally(() => setLoading(false));
  }, [id]);

  const instantCharge = async () => {
    if (!station) return;
    setStarting(true);
    try {
      const s = await api("/api/charging/start", {
        method: "POST",
        body: JSON.stringify({ station_id: station.station_id }),
      });
      router.replace(`/charging/${s.session_id}`);
    } catch (e: any) {
      if (Platform.OS === "web") window.alert(e.message); else Alert.alert("Error", e.message);
    } finally { setStarting(false); }
  };

  const bookSlot = async () => {
    setBooking(true);
    try {
      await api("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          station_id: station.station_id,
          slot_time: "Today 6:00 PM",
          charger_type: station.charger_types[0],
        }),
      });
      if (Platform.OS === "web") window.alert("Slot booked for Today 6:00 PM");
      else Alert.alert("Booked", "Slot booked for Today 6:00 PM");
    } catch (e: any) {
      if (Platform.OS === "web") window.alert(e.message); else Alert.alert("Error", e.message);
    } finally { setBooking(false); }
  };

  if (loading || !station) {
    return <View style={styles.center}><ActivityIndicator color={theme.colors.primary} size="large" /></View>;
  }

  const full = station.available_slots === 0;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View>
          <Image source={{ uri: station.images[0] }} style={styles.hero} />
          <SafeAreaView edges={["top"]} style={styles.heroTop}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()} testID="station-back-btn">
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn}>
              <Ionicons name="heart-outline" size={20} color="#fff" />
            </TouchableOpacity>
          </SafeAreaView>
          <View style={styles.heroGradient} />
        </View>

        <View style={styles.body}>
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{station.name}</Text>
              <Text style={styles.addr}>{station.address}</Text>
            </View>
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={12} color="#001107" />
              <Text style={styles.ratingText}>{station.rating}</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <Stat icon="flash" label={`${station.max_power_kw} kW`} sub="Max power" />
            <Stat icon="cash" label={`₹${station.price_per_kwh}`} sub="per kWh" />
            <Stat icon="car" label={`${station.available_slots}/${station.total_slots}`} sub="Slots free" />
          </View>

          <Text style={styles.sectionLabel}>CHARGER TYPES</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {station.charger_types.map((c: string) => (
              <View key={c} style={styles.typeChip}>
                <Ionicons name={c.includes("Fast") ? "flash" : "flash-outline"} size={14} color={theme.colors.primary} />
                <Text style={styles.typeText}>{c}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.sectionLabel}>AMENITIES</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {station.amenities.map((a: string) => (
              <View key={a} style={styles.amenityChip}><Text style={styles.amenityText}>{a}</Text></View>
            ))}
          </View>

          <Text style={styles.sectionLabel}>AVAILABILITY TODAY</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {["4:00 PM", "5:00 PM", "6:00 PM", "7:00 PM", "8:00 PM", "9:00 PM"].map((t, i) => (
              <View key={t} style={[styles.slotChip, i === 2 && styles.slotActive]}>
                <Text style={[styles.slotText, i === 2 && { color: "#001107", fontWeight: "700" }]}>{t}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.sectionLabel}>QUICK ACTIONS</Text>
          <TouchableOpacity style={styles.qrRow} testID="qr-scan-btn">
            <View style={styles.qrIcon}><Ionicons name="qr-code" size={22} color={theme.colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontWeight: "700" }}>Scan charger QR</Text>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>Start instantly at the plug</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View style={styles.ctaBar}>
        <Button
          title={full ? "Book for later" : "Book a slot"}
          variant="secondary"
          loading={booking}
          onPress={bookSlot}
          style={{ flex: 1 }}
          testID="book-slot-btn"
        />
        <View style={{ width: 10 }} />
        <Button
          title={starting ? "Starting…" : "Start charging"}
          loading={starting}
          disabled={full}
          onPress={instantCharge}
          style={{ flex: 1.2 }}
          testID="start-charging-btn"
        />
      </View>
    </View>
  );
}

function Stat({ icon, label, sub }: any) {
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.elevated, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.borderSubtle }}>
      <Ionicons name={icon} size={18} color={theme.colors.primary} />
      <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 6 }}>{label}</Text>
      <Text style={{ color: theme.colors.textSecondary, fontSize: 11 }}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.bg },
  hero: { width: "100%", height: 280 },
  heroTop: { position: "absolute", top: 0, left: 0, right: 0, padding: 16, flexDirection: "row", justifyContent: "space-between" },
  heroGradient: { position: "absolute", bottom: 0, left: 0, right: 0, height: 100, backgroundColor: "transparent" },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  body: { padding: 20, marginTop: -28, backgroundColor: theme.colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  title: { color: "#fff", fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  addr: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 4 },
  ratingPill: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  ratingText: { color: "#001107", fontWeight: "800", marginLeft: 4 },
  statsRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  sectionLabel: { color: theme.colors.textTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 2, marginTop: 24 },
  typeChip: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.elevated, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.borderSubtle, gap: 6 },
  typeText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  amenityChip: { backgroundColor: theme.colors.elevated, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  amenityText: { color: theme.colors.textSecondary, fontSize: 12 },
  slotChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: theme.colors.elevated, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  slotActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  slotText: { color: "#fff", fontSize: 13 },
  qrRow: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.elevated, padding: 14, borderRadius: 16, marginTop: 10, borderWidth: 1, borderColor: theme.colors.borderSubtle, gap: 12 },
  qrIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#0b2015", alignItems: "center", justifyContent: "center" },
  ctaBar: { position: "absolute", bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 28, backgroundColor: theme.colors.bg, borderTopWidth: 1, borderTopColor: theme.colors.borderSubtle, flexDirection: "row" },
});

import React, { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ImageBackground, Image, ActivityIndicator, RefreshControl, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, useAuth } from "../src/auth";
import { theme } from "../src/theme";
import { Card, Chip } from "../src/ui";

type Station = {
  station_id: string;
  name: string;
  address: string;
  images: string[];
  charger_types: string[];
  max_power_kw: number;
  price_per_kwh: number;
  available_slots: number;
  total_slots: number;
  rating: number;
  distance_km: number;
};

export default function Home() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fastOnly, setFastOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (fastOnly) params.set("fast_only", "true");
    if (availableOnly) params.set("available_only", "true");
    const data = await api(`/api/stations?${params.toString()}`);
    setStations(data);
  }, [fastOnly, availableOnly]);

  useEffect(() => { setLoading(true); load().finally(() => setLoading(false)); }, [load]);

  const filtered = stations.filter(s =>
    !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.address.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Pseudo map header */}
      <ImageBackground
        source={{ uri: "https://images.unsplash.com/photo-1569336415962-a4bd9f69cd83?w=1200" }}
        style={styles.mapArea}
        imageStyle={{ opacity: 0.35 }}
      >
        <View style={styles.mapOverlay} />
        <View style={styles.mapTop}>
          <TouchableOpacity onPress={() => router.push("/profile")} testID="profile-btn" style={styles.avatarBtn}>
            {user?.picture ? <Image source={{ uri: user.picture }} style={{ width: 40, height: 40, borderRadius: 20 }} /> :
              <Text style={{ color: "#001107", fontWeight: "800" }}>{user?.name?.[0] || "U"}</Text>}
          </TouchableOpacity>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={theme.colors.textSecondary} />
            <TextInput
              testID="station-search"
              placeholder="Where to charge?"
              placeholderTextColor={theme.colors.textSecondary}
              value={search}
              onChangeText={setSearch}
              style={styles.searchInput}
            />
          </View>
          <TouchableOpacity style={styles.iconBtn} onPress={() => router.push("/history")} testID="history-btn">
            <Ionicons name="time-outline" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* fake markers */}
        <View style={[styles.marker, { top: "28%", left: "22%" }]}><Ionicons name="flash" size={14} color="#001107" /></View>
        <View style={[styles.marker, { top: "45%", left: "62%" }]}><Ionicons name="flash" size={14} color="#001107" /></View>
        <View style={[styles.marker, { top: "62%", left: "34%" }]}><Ionicons name="flash" size={14} color="#001107" /></View>
        <View style={[styles.markerUser]}><View style={styles.markerUserDot} /></View>
      </ImageBackground>

      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chip label="All" active={!fastOnly && !availableOnly} onPress={() => { setFastOnly(false); setAvailableOnly(false); }} testID="filter-all" />
          <Chip label="⚡ Fast charger" active={fastOnly} onPress={() => setFastOnly(v => !v)} testID="filter-fast" />
          <Chip label="✓ Available" active={availableOnly} onPress={() => setAvailableOnly(v => !v)} testID="filter-available" />
          <Chip label="★ Top rated" />
          <Chip label="₹ Low price" />
        </ScrollView>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.colors.primary} />}
      >
        <Text style={styles.sectionTitle}>Nearby stations</Text>
        <Text style={styles.sectionSub}>{filtered.length} results within 10 km</Text>
        <View style={{ height: 12 }} />
        {loading ? (
          <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 32 }} />
        ) : filtered.length === 0 ? (
          <Card>
            <View style={{ alignItems: "center", padding: 16 }}>
              <Ionicons name="search-outline" size={36} color={theme.colors.textSecondary} />
              <Text style={{ color: theme.colors.textPrimary, fontWeight: "700", marginTop: 12 }}>No stations match</Text>
              <Text style={{ color: theme.colors.textSecondary, marginTop: 4 }}>Try clearing filters.</Text>
            </View>
          </Card>
        ) : (
          filtered.map(s => <StationCard key={s.station_id} station={s} onPress={() => router.push(`/station/${s.station_id}`)} />)
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function StationCard({ station, onPress }: { station: Station; onPress: () => void }) {
  const full = station.available_slots === 0;
  return (
    <TouchableOpacity activeOpacity={0.88} onPress={onPress} testID={`station-card-${station.station_id}`}>
      <View style={styles.stationCard}>
        <Image source={{ uri: station.images[0] }} style={styles.stationImg} />
        <View style={{ flex: 1, padding: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.stationName}>{station.name}</Text>
              <Text numberOfLines={1} style={styles.stationAddr}>{station.address}</Text>
            </View>
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={11} color="#001107" />
              <Text style={styles.ratingText}>{station.rating}</Text>
            </View>
          </View>
          <View style={styles.metaRow}>
            <View style={styles.metaItem}><Ionicons name="flash" size={13} color={theme.colors.primary} /><Text style={styles.metaText}>{station.max_power_kw} kW</Text></View>
            <View style={styles.metaItem}><Ionicons name="location" size={13} color={theme.colors.textSecondary} /><Text style={styles.metaText}>{station.distance_km} km</Text></View>
            <View style={styles.metaItem}><Text style={[styles.metaText, { color: theme.colors.primary, fontWeight: "700" }]}>₹{station.price_per_kwh}/kWh</Text></View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8 }}>
            <View style={[styles.slotDot, { backgroundColor: full ? theme.colors.error : theme.colors.success }]} />
            <Text style={[styles.slotText, { color: full ? theme.colors.error : theme.colors.success }]}>
              {full ? "Full" : `${station.available_slots}/${station.total_slots} slots free`}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  mapArea: { height: 260, backgroundColor: "#0e1a14" },
  mapOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,30,20,0.55)" },
  mapTop: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  avatarBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderRadius: 999, paddingHorizontal: 14, height: 44, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  searchInput: { flex: 1, color: "#fff", marginLeft: 8, fontSize: 14, outlineStyle: "none" as any },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.borderSubtle },
  marker: { position: "absolute", width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center", shadowColor: theme.colors.primary, shadowOpacity: 0.8, shadowRadius: 8 },
  markerUser: { position: "absolute", bottom: 40, left: "48%", width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: "#fff", backgroundColor: theme.colors.info, alignItems: "center", justifyContent: "center" },
  markerUserDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
  sectionTitle: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  sectionSub: { color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 },
  stationCard: { flexDirection: "row", backgroundColor: theme.colors.surface, borderRadius: 20, marginBottom: 12, overflow: "hidden", borderWidth: 1, borderColor: theme.colors.borderSubtle },
  stationImg: { width: 110, height: 130 },
  stationName: { color: "#fff", fontSize: 16, fontWeight: "700" },
  stationAddr: { color: theme.colors.textSecondary, fontSize: 12, marginTop: 2 },
  ratingPill: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.primary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginLeft: 8 },
  ratingText: { color: "#001107", fontSize: 11, fontWeight: "800", marginLeft: 3 },
  metaRow: { flexDirection: "row", marginTop: 10, gap: 12 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { color: theme.colors.textSecondary, fontSize: 12 },
  slotDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  slotText: { fontSize: 12, fontWeight: "600" },
});

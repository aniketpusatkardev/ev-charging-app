import React, { useEffect, useState, useCallback, useRef } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ImageBackground, Image, ActivityIndicator, RefreshControl, TextInput, Platform } from "react-native";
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
  search_distance_km?: number;
  outside_radius?: boolean;
  latitude: number;
  longitude: number;
};

type Coords = { lat: number; lng: number };
const MUMBAI_DEFAULT: Coords = { lat: 19.076, lng: 72.8777 };

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fastOnly, setFastOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [searchedArea, setSearchedArea] = useState<{ name: string; lat: number; lng: number } | null>(null);
  const [searching, setSearching] = useState(false);
  const [outsideRadius, setOutsideRadius] = useState(false);

  // User location
  const [userCoords, setUserCoords] = useState<Coords>(MUMBAI_DEFAULT);
  const [locStatus, setLocStatus] = useState<"unknown" | "granted" | "denied" | "unavailable">("unknown");

  useEffect(() => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocStatus("granted");
        },
        () => setLocStatus("denied"),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 }
      );
    } else {
      setLocStatus("unavailable");
    }
  }, []);

  const load = useCallback(async (opts?: { area?: { lat: number; lng: number } }) => {
    const params = new URLSearchParams();
    if (fastOnly) params.set("fast_only", "true");
    if (availableOnly) params.set("available_only", "true");
    params.set("lat", String(userCoords.lat));
    params.set("lng", String(userCoords.lng));
    if (opts?.area) {
      params.set("near_lat", String(opts.area.lat));
      params.set("near_lng", String(opts.area.lng));
      params.set("radius_km", "5");
    }
    const data: Station[] = await api(`/api/stations?${params.toString()}`);
    setStations(data);
    setOutsideRadius(!!(data[0] as any)?.outside_radius);
  }, [fastOnly, availableOnly, userCoords]);

  useEffect(() => {
    setLoading(true);
    load(searchedArea ? { area: searchedArea } : undefined).finally(() => setLoading(false));
  }, [load, searchedArea]);

  const debounce = useRef<any>(null);
  const onSearchChange = (text: string) => {
    setSearch(text);
    if (debounce.current) clearTimeout(debounce.current);
    if (!text.trim()) { setSearchedArea(null); setOutsideRadius(false); return; }
    debounce.current = setTimeout(() => geocodeAndSearch(text), 600);
  };

  const geocodeAndSearch = async (q: string) => {
    if (!q.trim()) return;
    setSearching(true);
    try {
      const res = await api(`/api/geocode?q=${encodeURIComponent(q)}`);
      if (res?.found) {
        setSearchedArea({ name: res.display_name?.split(",").slice(0, 2).join(", ") || q, lat: res.lat, lng: res.lng });
      } else {
        setSearchedArea(null);
      }
    } catch {
      setSearchedArea(null);
    } finally { setSearching(false); }
  };

  const clearArea = () => {
    setSearch(""); setSearchedArea(null); setOutsideRadius(false);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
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
              placeholder="Search area or station — e.g. Bandra"
              placeholderTextColor={theme.colors.textSecondary}
              value={search}
              onChangeText={onSearchChange}
              onSubmitEditing={() => geocodeAndSearch(search)}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {searching ? <ActivityIndicator size="small" color={theme.colors.primary} /> :
             search ? <TouchableOpacity onPress={clearArea} testID="clear-search-btn"><Ionicons name="close-circle" size={18} color={theme.colors.textSecondary} /></TouchableOpacity> : null}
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

        {/* Location status pill */}
        <View style={styles.locPill}>
          <Ionicons name={locStatus === "granted" ? "navigate" : "location-outline"} size={12} color={theme.colors.primary} />
          <Text style={styles.locPillText}>
            {locStatus === "granted" ? "Using your location" : locStatus === "denied" ? "Location denied · using Mumbai" : locStatus === "unavailable" ? "Mumbai (default)" : "Locating you…"}
          </Text>
        </View>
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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(searchedArea ? { area: searchedArea } : undefined); setRefreshing(false); }} tintColor={theme.colors.primary} />}
      >
        {searchedArea && (
          <View style={styles.areaBanner} testID="area-banner">
            <Ionicons name="location" size={16} color={theme.colors.primary} />
            <Text style={styles.areaBannerText}>
              {outsideRadius ? "No chargers within 5 km of " : "Stations near "}
              <Text style={{ fontWeight: "800" }}>{searchedArea.name}</Text>
              {outsideRadius ? " — showing 5 nearest instead." : ""}
            </Text>
            <TouchableOpacity onPress={clearArea}><Ionicons name="close" size={18} color={theme.colors.textSecondary} /></TouchableOpacity>
          </View>
        )}

        <Text style={styles.sectionTitle}>{searchedArea ? "Search results" : "Nearby stations"}</Text>
        <Text style={styles.sectionSub}>{stations.length} {stations.length === 1 ? "station" : "stations"}{searchedArea ? "" : " near you"}</Text>
        <View style={{ height: 12 }} />
        {loading ? (
          <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 32 }} />
        ) : stations.length === 0 ? (
          <Card>
            <View style={{ alignItems: "center", padding: 16 }}>
              <Ionicons name="search-outline" size={36} color={theme.colors.textSecondary} />
              <Text style={{ color: theme.colors.textPrimary, fontWeight: "700", marginTop: 12 }}>No stations match</Text>
              <Text style={{ color: theme.colors.textSecondary, marginTop: 4 }}>Try clearing filters.</Text>
            </View>
          </Card>
        ) : (
          stations.map(s => <StationCard key={s.station_id + (s.search_distance_km ?? "")} station={s} onPress={() => router.push(`/station/${s.station_id}`)} />)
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
            <View style={styles.metaItem}><Ionicons name="navigate" size={13} color={theme.colors.textSecondary} /><Text style={styles.metaText}>{station.distance_km} km</Text></View>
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
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderRadius: 999, paddingHorizontal: 14, height: 44, borderWidth: 1, borderColor: theme.colors.borderSubtle, gap: 8 },
  searchInput: { flex: 1, color: "#fff", fontSize: 14, outlineStyle: "none" as any },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.borderSubtle },
  marker: { position: "absolute", width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  markerUser: { position: "absolute", bottom: 40, left: "48%", width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: "#fff", backgroundColor: theme.colors.info, alignItems: "center", justifyContent: "center" },
  markerUserDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#fff" },
  locPill: { position: "absolute", bottom: 12, left: 16, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.7)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  locPillText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  areaBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: theme.colors.elevated, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.primary, marginBottom: 14 },
  areaBannerText: { color: "#fff", fontSize: 13, flex: 1, lineHeight: 18 },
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

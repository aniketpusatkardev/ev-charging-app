import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ImageBackground, ActivityIndicator, ScrollView, TouchableOpacity, Image, Platform } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth, api } from "../src/auth";
import { theme } from "../src/theme";
import { Ionicons } from "@expo/vector-icons";
import { MapView } from "../src/MapView";

const DESIRED_ROLE_KEY = "voltgo_desired_role";

function rememberDesiredRole(role: "customer" | "partner") {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.localStorage.setItem(DESIRED_ROLE_KEY, role);
  }
}

type LocState = "prompt" | "requesting" | "granted" | "denied" | "unavailable";

export default function Index() {
  const router = useRouter();
  const { user, loading, loginWithGoogle, devLogin } = useAuth();
  const [picking, setPicking] = useState<null | "customer" | "partner" | "admin">(null);
  const [locState, setLocState] = useState<LocState>("prompt");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [stations, setStations] = useState<any[]>([]);

  // Auto redirect logged-in users
  useEffect(() => {
    if (loading || !user || !user.role) return;
    if (user.role === "customer") router.replace("/home");
    else if (user.role === "partner") router.replace("/partner/dashboard");
    else if (user.role === "admin") router.replace("/admin/dashboard");
  }, [user, loading, router]);

  // Load nearby stations once we have coords
  useEffect(() => {
    if (!coords) return;
    api(`/api/stations?lat=${coords.lat}&lng=${coords.lng}`)
      .then(setStations)
      .catch(() => setStations([]));
  }, [coords]);

  const requestLocation = () => {
    if (Platform.OS !== "web" || typeof navigator === "undefined" || !navigator.geolocation) {
      setLocState("unavailable");
      return;
    }
    setLocState("requesting");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocState("granted");
      },
      () => setLocState("denied"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 }
    );
  };

  // Loading auth state
  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.bg }]}>
        <ActivityIndicator color={theme.colors.primary} size="large" />
      </View>
    );
  }

  // Logged in but no role → role picker
  if (user && !user.role) {
    return <RolePicker />;
  }

  const startGoogleAs = (role: "customer" | "partner") => {
    rememberDesiredRole(role);
    loginWithGoogle();
  };

  // PHASE 1 — Permission prompt (no map yet)
  if (locState !== "granted") {
    return (
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <ImageBackground
          source={{ uri: "https://images.unsplash.com/photo-1707758283344-28fcbe00be37?w=1600" }}
          style={styles.hero}
          imageStyle={{ opacity: 0.5 }}
        >
          <View style={styles.heroOverlay} />
          <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: "space-between" }}>
            <View style={styles.brandRow}>
              <View style={styles.logoBox}><Ionicons name="flash" size={22} color="#001107" /></View>
              <Text style={styles.brand}>VoltGo</Text>
            </View>

            <View>
              <Text style={styles.tagline}>Charge up.{"\n"}Anywhere.</Text>
              <Text style={styles.subtag}>India&apos;s cleanest two-sided EV charging network.</Text>
            </View>

            <View style={styles.permCard}>
              <View style={styles.pinIconWrap}>
                <Ionicons name="navigate" size={26} color={theme.colors.primary} />
              </View>
              <Text style={styles.permTitle}>Find chargers near you</Text>
              <Text style={styles.permSub}>
                We need your location to show EV stations on the map and calculate accurate distances.
              </Text>
              {locState === "denied" && (
                <Text style={styles.permError}>
                  Permission denied. Click below to retry, or enable location in your browser settings.
                </Text>
              )}
              {locState === "unavailable" && (
                <Text style={styles.permError}>
                  Geolocation isn&apos;t available in this browser. You can still continue.
                </Text>
              )}
              <TouchableOpacity
                testID="allow-location-btn"
                activeOpacity={0.85}
                onPress={requestLocation}
                disabled={locState === "requesting"}
                style={styles.allowBtn}
              >
                {locState === "requesting" ? (
                  <ActivityIndicator color="#001107" />
                ) : (
                  <>
                    <Ionicons name="navigate" size={18} color="#001107" />
                    <Text style={styles.allowBtnText}>
                      {locState === "denied" ? "Try again" : "Allow location"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                testID="skip-location-btn"
                onPress={() => { setCoords({ lat: 19.076, lng: 72.8777 }); setLocState("granted"); }}
              >
                <Text style={styles.skipText}>Skip — use Mumbai (default)</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </ImageBackground>
      </SafeAreaView>
    );
  }

  // PHASE 2 — Location granted: show map + login overlay
  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <View style={{ flex: 1 }}>
        {/* Map fills available space */}
        <View style={styles.mapWrap}>
          <MapView
            user={coords}
            markers={stations.map(s => ({ lat: s.latitude, lng: s.longitude, title: s.name, subtitle: `${s.distance_km} km · ₹${s.price_per_kwh}/kWh` }))}
            height={Platform.OS === "web" ? (typeof window !== "undefined" ? window.innerHeight : 800) : 800}
          />
        </View>

        {/* Top brand bar */}
        <SafeAreaView edges={["top"]} style={styles.topBar} pointerEvents="box-none">
          <View style={styles.topBarInner}>
            <View style={styles.brandRowSm}>
              <View style={styles.logoBoxSm}><Ionicons name="flash" size={16} color="#001107" /></View>
              <Text style={styles.brandSm}>VoltGo</Text>
            </View>
            <View style={styles.statBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.statText}>{stations.length} stations live</Text>
            </View>
          </View>
        </SafeAreaView>

        {/* Bottom sheet with login CTAs */}
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>Sign in to start charging</Text>
          <Text style={styles.sheetSub}>Find chargers, book slots, pay & track usage — all in one app.</Text>

          <View style={{ height: 16 }} />

          <TouchableOpacity
            testID="login-as-driver"
            activeOpacity={0.85}
            onPress={() => startGoogleAs("customer")}
            style={[styles.entryBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Ionicons name="car-sport" size={20} color="#001107" />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={[styles.entryTitle, { color: "#001107" }]}>I drive an EV</Text>
              <Text style={[styles.entrySub, { color: "#003319" }]}>Sign in with Google · find chargers</Text>
            </View>
            <Ionicons name="logo-google" size={18} color="#001107" />
          </TouchableOpacity>

          <View style={{ height: 10 }} />

          <TouchableOpacity
            testID="login-as-partner"
            activeOpacity={0.85}
            onPress={() => startGoogleAs("partner")}
            style={[styles.entryBtn, { backgroundColor: theme.colors.elevated, borderWidth: 1, borderColor: theme.colors.borderSubtle }]}
          >
            <Ionicons name="business" size={20} color={theme.colors.primary} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={[styles.entryTitle, { color: "#fff" }]}>I host a property</Text>
              <Text style={[styles.entrySub, { color: theme.colors.textSecondary }]}>Sign in with Google · earn from parking</Text>
            </View>
            <Ionicons name="logo-google" size={18} color="#fff" />
          </TouchableOpacity>

          <Text style={styles.demoLabel}>OR TRY DEMO MODE</Text>
          <View style={styles.demoRow}>
            <TouchableOpacity
              testID="demo-customer-btn"
              style={[styles.demoBtn, picking === "customer" && styles.demoBtnActive]}
              onPress={async () => { setPicking("customer"); try { await devLogin("customer"); } finally { setPicking(null); } }}
            >
              <Ionicons name="car-sport" size={16} color={theme.colors.primary} />
              <Text style={styles.demoBtnText}>Customer</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="demo-partner-btn"
              style={[styles.demoBtn, picking === "partner" && styles.demoBtnActive]}
              onPress={async () => { setPicking("partner"); try { await devLogin("partner"); } finally { setPicking(null); } }}
            >
              <Ionicons name="business" size={16} color={theme.colors.primary} />
              <Text style={styles.demoBtnText}>Partner</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="demo-admin-btn"
              style={[styles.demoBtn, picking === "admin" && styles.demoBtnActive]}
              onPress={async () => { setPicking("admin"); try { await devLogin("admin"); } finally { setPicking(null); } }}
            >
              <Ionicons name="shield-checkmark" size={16} color={theme.colors.primary} />
              <Text style={styles.demoBtnText}>Admin</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function RolePicker() {
  const { user, setRole, logout } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState<null | "customer" | "partner">(null);

  const pick = async (r: "customer" | "partner") => {
    setLoading(r);
    try {
      await setRole(r);
      router.replace(r === "customer" ? "/home" : "/partner/dashboard");
    } finally { setLoading(null); }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={{ padding: 24, flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 32 }}>
          {user?.picture ? (
            <Image source={{ uri: user.picture }} style={{ width: 44, height: 44, borderRadius: 22 }} />
          ) : (
            <View style={[styles.logoBox, { width: 44, height: 44, borderRadius: 22 }]}>
              <Text style={{ color: "#001107", fontWeight: "800" }}>{user?.name?.[0] || "V"}</Text>
            </View>
          )}
          <View style={{ marginLeft: 12, flex: 1 }}>
            <Text style={styles.hello}>Welcome,</Text>
            <Text style={styles.name}>{user?.name}</Text>
          </View>
          <TouchableOpacity onPress={logout} testID="role-logout-btn">
            <Text style={{ color: theme.colors.textSecondary }}>Sign out</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.pickTitle}>How do you want to use VoltGo?</Text>
        <Text style={styles.pickSub}>You can switch later from profile.</Text>
        <View style={{ height: 24 }} />
        <TouchableOpacity style={styles.roleCard} onPress={() => pick("customer")} testID="role-customer-btn" activeOpacity={0.85}>
          <View style={styles.roleIcon}><Ionicons name="car-sport" size={28} color={theme.colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.roleTitle}>I drive an EV</Text>
            <Text style={styles.roleDesc}>Find, book and pay at chargers near you.</Text>
          </View>
          {loading === "customer" ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name="chevron-forward" size={22} color={theme.colors.textSecondary} />}
        </TouchableOpacity>
        <View style={{ height: 12 }} />
        <TouchableOpacity style={styles.roleCard} onPress={() => pick("partner")} testID="role-partner-btn" activeOpacity={0.85}>
          <View style={styles.roleIcon}><Ionicons name="business" size={28} color={theme.colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.roleTitle}>I own a location</Text>
            <Text style={styles.roleDesc}>List parking / property and earn from every session.</Text>
          </View>
          {loading === "partner" ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name="chevron-forward" size={22} color={theme.colors.textSecondary} />}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  hero: { flex: 1, backgroundColor: "#000" },
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.65)" },
  brandRow: { flexDirection: "row", alignItems: "center" },
  logoBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  brand: { color: "#fff", fontSize: 22, fontWeight: "800", marginLeft: 10, letterSpacing: 0.5 },
  tagline: { color: "#fff", fontSize: 44, fontWeight: "800", letterSpacing: -1.5, lineHeight: 48 },
  subtag: { color: theme.colors.textSecondary, fontSize: 15, lineHeight: 22, marginTop: 14 },
  permCard: { backgroundColor: "rgba(18,18,18,0.92)", borderWidth: 1, borderColor: theme.colors.borderSubtle, borderRadius: 24, padding: 22 },
  pinIconWrap: { width: 54, height: 54, borderRadius: 16, backgroundColor: "rgba(0,230,118,0.12)", alignItems: "center", justifyContent: "center", marginBottom: 14 },
  permTitle: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: -0.4 },
  permSub: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 6 },
  permError: { color: theme.colors.warning, fontSize: 13, marginTop: 12 },
  allowBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: theme.colors.primary, paddingVertical: 16, borderRadius: 999, marginTop: 18 },
  allowBtnText: { color: "#001107", fontWeight: "800", fontSize: 16 },
  skipText: { color: theme.colors.textSecondary, textAlign: "center", marginTop: 14, fontSize: 13, textDecorationLine: "underline" },
  // Map+sheet phase
  mapWrap: { ...StyleSheet.absoluteFillObject },
  topBar: { position: "absolute", top: 0, left: 0, right: 0 },
  topBarInner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14 },
  brandRowSm: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  logoBoxSm: { width: 22, height: 22, borderRadius: 6, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  brandSm: { color: "#fff", fontSize: 14, fontWeight: "800", marginLeft: 8 },
  statBadge: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: theme.colors.primary, marginRight: 6 },
  statText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "rgba(10,10,10,0.97)", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, borderTopWidth: 1, borderTopColor: theme.colors.borderSubtle },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: theme.colors.borderSubtle, alignSelf: "center", marginBottom: 14 },
  sheetTitle: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: -0.3 },
  sheetSub: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 4 },
  entryBtn: { flexDirection: "row", alignItems: "center", padding: 16, borderRadius: 16 },
  entryTitle: { fontSize: 15, fontWeight: "800" },
  entrySub: { fontSize: 11, marginTop: 2 },
  demoLabel: { textAlign: "center", color: theme.colors.textTertiary, fontSize: 10, fontWeight: "700", letterSpacing: 2, marginTop: 16, marginBottom: 8 },
  demoRow: { flexDirection: "row", gap: 8 },
  demoBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: theme.colors.elevated, paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  demoBtnActive: { borderColor: theme.colors.primary },
  demoBtnText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  hello: { color: theme.colors.textSecondary, fontSize: 13 },
  name: { color: "#fff", fontSize: 18, fontWeight: "700" },
  pickTitle: { color: "#fff", fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  pickSub: { color: theme.colors.textSecondary, fontSize: 14, marginTop: 6 },
  roleCard: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  roleIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", marginRight: 14 },
  roleTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  roleDesc: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 4 },
});

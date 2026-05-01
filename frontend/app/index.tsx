import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ImageBackground, ActivityIndicator, ScrollView, TouchableOpacity, Image, Platform } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../src/auth";
import { theme } from "../src/theme";
import { Ionicons } from "@expo/vector-icons";

const DESIRED_ROLE_KEY = "voltgo_desired_role";

function rememberDesiredRole(role: "customer" | "partner") {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.localStorage.setItem(DESIRED_ROLE_KEY, role);
  }
}

export default function Index() {
  const router = useRouter();
  const { user, loading, loginWithGoogle, devLogin } = useAuth();
  const [picking, setPicking] = useState<null | "customer" | "partner" | "admin">(null);

  useEffect(() => {
    if (loading || !user) return;
    if (!user.role) return;
    if (user.role === "customer") router.replace("/home");
    else if (user.role === "partner") router.replace("/partner/dashboard");
    else if (user.role === "admin") router.replace("/admin/dashboard");
  }, [user, loading, router]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.bg }]}>
        <ActivityIndicator color={theme.colors.primary} size="large" />
      </View>
    );
  }

  if (user && !user.role) {
    return <RolePicker />;
  }

  const startGoogleAs = (role: "customer" | "partner") => {
    rememberDesiredRole(role);
    loginWithGoogle();
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <ImageBackground
        source={{ uri: "https://images.unsplash.com/photo-1707758283344-28fcbe00be37?w=1600" }}
        style={styles.hero}
        imageStyle={{ opacity: 0.55 }}
      >
        <View style={styles.heroOverlay} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: "flex-end" }}>
          <View style={styles.brandRow}>
            <View style={styles.logoBox}>
              <Ionicons name="flash" size={22} color="#001107" />
            </View>
            <Text style={styles.brand}>VoltGo</Text>
          </View>

          <Text style={styles.tagline}>Charge up.{"\n"}Anywhere.</Text>
          <Text style={styles.subtag}>
            India&apos;s cleanest two-sided EV charging network. Find a fast charger in seconds — or host one and earn passively.
          </Text>

          <View style={{ height: 28 }} />

          <TouchableOpacity
            testID="login-as-driver"
            activeOpacity={0.85}
            onPress={() => startGoogleAs("customer")}
            style={[styles.entryBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Ionicons name="car-sport" size={20} color="#001107" />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={[styles.entryTitle, { color: "#001107" }]}>I drive an EV</Text>
              <Text style={[styles.entrySub, { color: "#003319" }]}>Sign in with Google · find chargers near you</Text>
            </View>
            <Ionicons name="logo-google" size={18} color="#001107" />
          </TouchableOpacity>

          <View style={{ height: 12 }} />

          <TouchableOpacity
            testID="login-as-partner"
            activeOpacity={0.85}
            onPress={() => startGoogleAs("partner")}
            style={[styles.entryBtn, { backgroundColor: theme.colors.elevated, borderWidth: 1, borderColor: theme.colors.borderSubtle }]}
          >
            <Ionicons name="business" size={20} color={theme.colors.primary} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={[styles.entryTitle, { color: "#fff" }]}>I host a property</Text>
              <Text style={[styles.entrySub, { color: theme.colors.textSecondary }]}>Sign in with Google · earn from your parking</Text>
            </View>
            <Ionicons name="logo-google" size={18} color="#fff" />
          </TouchableOpacity>

          <Text style={styles.demoLabel}>OR TRY DEMO MODE (no Google)</Text>
          <View style={styles.demoRow}>
            <TouchableOpacity
              testID="demo-customer-btn"
              style={[styles.demoBtn, picking === "customer" && styles.demoBtnActive]}
              onPress={async () => { setPicking("customer"); try { await devLogin("customer"); } finally { setPicking(null); } }}
            >
              <Ionicons name="car-sport" size={18} color={theme.colors.primary} />
              <Text style={styles.demoBtnText}>Customer</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="demo-partner-btn"
              style={[styles.demoBtn, picking === "partner" && styles.demoBtnActive]}
              onPress={async () => { setPicking("partner"); try { await devLogin("partner"); } finally { setPicking(null); } }}
            >
              <Ionicons name="business" size={18} color={theme.colors.primary} />
              <Text style={styles.demoBtnText}>Partner</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="demo-admin-btn"
              style={[styles.demoBtn, picking === "admin" && styles.demoBtnActive]}
              onPress={async () => { setPicking("admin"); try { await devLogin("admin"); } finally { setPicking(null); } }}
            >
              <Ionicons name="shield-checkmark" size={18} color={theme.colors.primary} />
              <Text style={styles.demoBtnText}>Admin</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>By continuing, you agree to VoltGo&apos;s Terms & Privacy.</Text>
        </ScrollView>
      </ImageBackground>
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
  heroOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.55)" },
  brandRow: { flexDirection: "row", alignItems: "center", marginBottom: 24 },
  logoBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  brand: { color: "#fff", fontSize: 22, fontWeight: "800", marginLeft: 10, letterSpacing: 0.5 },
  tagline: { color: "#fff", fontSize: 44, fontWeight: "800", letterSpacing: -1.5, lineHeight: 48 },
  subtag: { color: theme.colors.textSecondary, fontSize: 15, lineHeight: 22, marginTop: 14 },
  entryBtn: { flexDirection: "row", alignItems: "center", padding: 18, borderRadius: 18 },
  entryTitle: { fontSize: 16, fontWeight: "800" },
  entrySub: { fontSize: 12, marginTop: 2 },
  demoLabel: { textAlign: "center", color: theme.colors.textTertiary, fontSize: 11, fontWeight: "700", letterSpacing: 2, marginVertical: 14 },
  demoRow: { flexDirection: "row", gap: 8 },
  demoBtn: { flex: 1, backgroundColor: theme.colors.elevated, paddingVertical: 12, borderRadius: 14, alignItems: "center", borderWidth: 1, borderColor: theme.colors.borderSubtle },
  demoBtnActive: { borderColor: theme.colors.primary },
  demoBtnText: { color: "#fff", fontSize: 12, fontWeight: "600", marginTop: 4 },
  footer: { color: theme.colors.textTertiary, fontSize: 11, textAlign: "center", marginTop: 20 },
  hello: { color: theme.colors.textSecondary, fontSize: 13 },
  name: { color: "#fff", fontSize: 18, fontWeight: "700" },
  pickTitle: { color: "#fff", fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  pickSub: { color: theme.colors.textSecondary, fontSize: 14, marginTop: 6 },
  roleCard: { flexDirection: "row", alignItems: "center", backgroundColor: theme.colors.surface, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: theme.colors.borderSubtle },
  roleIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: theme.colors.elevated, alignItems: "center", justifyContent: "center", marginRight: 14 },
  roleTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  roleDesc: { color: theme.colors.textSecondary, fontSize: 13, marginTop: 4 },
});

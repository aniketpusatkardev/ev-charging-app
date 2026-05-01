import React, { useEffect, useRef } from "react";
import { View, Text, ActivityIndicator, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useAuth, api, setToken } from "../src/auth";
import { theme } from "../src/theme";

export default function AuthCallback() {
  const router = useRouter();
  const { setUserDirect } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    (async () => {
      if (Platform.OS !== "web" || typeof window === "undefined") {
        router.replace("/");
        return;
      }
      const hash = window.location.hash || "";
      const match = hash.match(/session_id=([^&]+)/);
      if (!match) {
        router.replace("/");
        return;
      }
      const session_id = decodeURIComponent(match[1]);
      try {
        const res = await api("/api/auth/session", {
          method: "POST",
          body: JSON.stringify({ session_id }),
        });
        if (res?.session_token) setToken(res.session_token);
        let user = res.user;
        // Apply desired role from landing CTA, if any
        const desired = window.localStorage.getItem("voltgo_desired_role");
        if (desired === "customer" || desired === "partner") {
          if (!user?.role || (user.role !== desired && user.role !== "admin")) {
            try {
              const updated = await api("/api/auth/set-role", {
                method: "POST",
                body: JSON.stringify({ role: desired }),
              });
              user = updated;
            } catch {}
          }
          window.localStorage.removeItem("voltgo_desired_role");
        }
        setUserDirect(user, res.session_token);
        window.history.replaceState({}, document.title, "/");
        router.replace("/");
      } catch {
        router.replace("/");
      }
    })();
  }, [router, setUserDirect]);

  return (
    <View style={styles.center}>
      <ActivityIndicator color={theme.colors.primary} size="large" />
      <Text style={{ color: theme.colors.textSecondary, marginTop: 16 }}>Signing you in…</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.bg },
});

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Platform } from "react-native";

export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  role?: "customer" | "partner" | "admin" | null;
};

const API = process.env.EXPO_PUBLIC_BACKEND_URL as string;

const TOKEN_KEY = "voltgo_session_token";

function getToken(): string | null {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return window.localStorage.getItem(TOKEN_KEY);
  }
  return (global as any).__voltgo_token || null;
}
function setToken(t: string | null) {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    if (t) window.localStorage.setItem(TOKEN_KEY, t);
    else window.localStorage.removeItem(TOKEN_KEY);
  } else {
    (global as any).__voltgo_token = t;
  }
}

export async function api(path: string, opts: RequestInit = {}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as any),
  };
  const t = getToken();
  if (t) headers["Authorization"] = `Bearer ${t}`;
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers,
    credentials: "include",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.detail || `HTTP ${res.status}`);
  return data;
}

type Ctx = {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  loginWithGoogle: () => void;
  devLogin: (role: "customer" | "partner" | "admin") => Promise<void>;
  setRole: (role: "customer" | "partner") => Promise<void>;
  setUserDirect: (u: User | null, token?: string | null) => void;
};

const AuthCtx = createContext<Ctx>({} as any);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const me = await api("/api/auth/me");
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined" &&
        window.location.hash?.includes("session_id=")) {
      setLoading(false);
      return;
    }
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try { await api("/api/auth/logout", { method: "POST" }); } catch {}
    setToken(null);
    setUser(null);
  }, []);

  const loginWithGoogle = useCallback(() => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const redirectUrl = window.location.origin + "/auth-callback";
    window.location.href =
      "https://auth.emergentagent.com/?redirect=" + encodeURIComponent(redirectUrl);
  }, []);

  const devLogin = useCallback(async (role: "customer" | "partner" | "admin") => {
    const res = await api("/api/auth/dev-login", {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    if (res?.session_token) setToken(res.session_token);
    setUser(res.user);
  }, []);

  const setRole = useCallback(async (role: "customer" | "partner") => {
    const res = await api("/api/auth/set-role", {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    setUser(res);
  }, []);

  const setUserDirect = useCallback((u: User | null, token?: string | null) => {
    if (token !== undefined) setToken(token);
    setUser(u);
  }, []);

  return (
    <AuthCtx.Provider value={{ user, loading, refresh, logout, loginWithGoogle, devLogin, setRole, setUserDirect }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
export { setToken, getToken };

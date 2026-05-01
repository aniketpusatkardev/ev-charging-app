import React, { useEffect, useRef, useState } from "react";
import { View, Text, Platform } from "react-native";

type Coords = { lat: number; lng: number };
type Marker = { lat: number; lng: number; title: string; subtitle?: string };

declare global { interface Window { L: any; } }

let leafletLoading: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoading) return leafletLoading;
  leafletLoading = new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(link);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = (e) => reject(e);
    document.head.appendChild(script);
  });
  return leafletLoading;
}

type Props = {
  user: Coords | null;
  markers: Marker[];
  height?: number;
  onMarkerClick?: (idx: number) => void;
};

export function MapView({ user, markers, height = 320, onMarkerClick }: Props) {
  const containerRef = useRef<any>(null);
  const mapRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    let cancelled = false;
    loadLeaflet().then(L => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const center = user || (markers[0] ? { lat: markers[0].lat, lng: markers[0].lng } : { lat: 19.076, lng: 72.8777 });
      const map = L.map(containerRef.current, { zoomControl: true, attributionControl: false }).setView([center.lat, center.lng], 13);
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 20,
      }).addTo(map);
      mapRef.current = map;
      setReady(true);
    }).catch(() => {});
    return () => {
      cancelled = true;
      if (mapRef.current) {
        try { mapRef.current.remove(); } catch {}
        mapRef.current = null;
      }
    };
  }, []);

  // Update user marker
  const userMarkerRef = useRef<any>(null);
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const L = window.L;
    if (userMarkerRef.current) {
      mapRef.current.removeLayer(userMarkerRef.current);
      userMarkerRef.current = null;
    }
    if (user) {
      const userIcon = L.divIcon({
        className: "voltgo-user-icon",
        html: `<div style="width:18px;height:18px;border-radius:50%;background:#007AFF;border:3px solid #fff;box-shadow:0 0 0 4px rgba(0,122,255,0.25);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      userMarkerRef.current = L.marker([user.lat, user.lng], { icon: userIcon }).addTo(mapRef.current);
      mapRef.current.setView([user.lat, user.lng], mapRef.current.getZoom() || 13, { animate: true });
    }
  }, [user, ready]);

  // Station markers
  const stationLayerRef = useRef<any>(null);
  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const L = window.L;
    if (stationLayerRef.current) {
      mapRef.current.removeLayer(stationLayerRef.current);
    }
    stationLayerRef.current = L.layerGroup().addTo(mapRef.current);
    markers.forEach((m, idx) => {
      const evIcon = L.divIcon({
        className: "voltgo-ev-icon",
        html: `<div style="width:32px;height:32px;border-radius:50%;background:#00E676;border:2px solid #001107;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,230,118,0.5);">
                 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#001107" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
               </div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const marker = L.marker([m.lat, m.lng], { icon: evIcon }).addTo(stationLayerRef.current);
      marker.bindTooltip(`<b style="color:#fff">${m.title}</b>${m.subtitle ? `<br/><span style='color:#a0a0a0'>${m.subtitle}</span>` : ""}`, {
        direction: "top", offset: [0, -10],
        className: "voltgo-tip",
      });
      if (onMarkerClick) {
        marker.on("click", () => onMarkerClick(idx));
      }
    });
    // Inject style for tooltip if not yet
    if (typeof document !== "undefined" && !document.getElementById("voltgo-tip-style")) {
      const s = document.createElement("style");
      s.id = "voltgo-tip-style";
      s.innerHTML = `
        .voltgo-tip { background:#121212 !important; border:1px solid rgba(255,255,255,0.1) !important; color:#fff !important; padding:6px 10px !important; border-radius:8px !important; }
        .voltgo-tip:before { display:none !important; }
        .leaflet-container { background: #0a0a0a !important; }
      `;
      document.head.appendChild(s);
    }
    // Auto-fit if we have user + markers
    if (user && markers.length) {
      const pts = [[user.lat, user.lng] as [number, number], ...markers.map(m => [m.lat, m.lng] as [number, number])];
      try {
        mapRef.current.fitBounds(pts, { padding: [40, 40], maxZoom: 14 });
      } catch {}
    }
  }, [markers, ready, onMarkerClick, user]);

  if (Platform.OS !== "web") {
    return (
      <View style={{ height, backgroundColor: "#0e1a14", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#a0a0a0", fontSize: 12 }}>Map (mobile native build coming soon)</Text>
      </View>
    );
  }

  return (
    <View style={{ height, width: "100%", overflow: "hidden", backgroundColor: "#0a0a0a" }}>
      <div ref={containerRef as any} style={{ height: "100%", width: "100%" }} />
    </View>
  );
}

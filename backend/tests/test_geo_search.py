"""Iteration 4 — geocode + nearby/area-search station tests."""
import os
import pytest
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://power-grid-app.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"


# ---------- /api/geocode ----------
def test_geocode_bandra_mumbai_found():
    r = requests.get(f"{API}/geocode", params={"q": "Bandra Mumbai"}, timeout=20)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j.get("found") is True
    assert isinstance(j["lat"], float) and isinstance(j["lng"], float)
    # Bandra is roughly 19.05N 72.83E
    assert 18.5 < j["lat"] < 19.5
    assert 72.5 < j["lng"] < 73.2
    assert "display_name" in j and isinstance(j["display_name"], str)


def test_geocode_too_short_returns_400():
    r = requests.get(f"{API}/geocode", params={"q": "A"}, timeout=15)
    assert r.status_code == 400


def test_geocode_garbage_returns_not_found():
    # 2+ chars but unlikely to resolve
    r = requests.get(f"{API}/geocode", params={"q": "zzzzzqqqxxnotaplace12345"}, timeout=20)
    assert r.status_code == 200
    j = r.json()
    assert j.get("found") is False


# ---------- /api/stations area search ----------
def test_stations_near_bandra_within_5km():
    # Bandra ~ 19.06, 72.83 — seed has Bandra/BKC/Worli within 5km
    r = requests.get(
        f"{API}/stations",
        params={"near_lat": 19.06, "near_lng": 72.83, "radius_km": 5},
        timeout=20,
    )
    assert r.status_code == 200, r.text
    docs = r.json()
    assert isinstance(docs, list) and len(docs) >= 1
    # All within 5km, sorted ascending, no outside_radius flag
    last = -1.0
    for d in docs:
        assert "search_distance_km" in d
        assert d["search_distance_km"] <= 5.0
        assert d["search_distance_km"] >= last
        last = d["search_distance_km"]
        assert not d.get("outside_radius")


def test_stations_near_delhi_falls_back_to_nearest_5_outside_radius():
    # Delhi is ~1100km from Mumbai seed cluster — guaranteed no match within 5km
    r = requests.get(
        f"{API}/stations",
        params={"near_lat": 28.6, "near_lng": 77.2, "radius_km": 5},
        timeout=20,
    )
    assert r.status_code == 200, r.text
    docs = r.json()
    assert isinstance(docs, list)
    assert len(docs) == 5  # exactly 5 nearest fallback
    for d in docs:
        assert d.get("outside_radius") is True
        assert "search_distance_km" in d
        assert d["search_distance_km"] > 5.0
    # sorted ascending by search_distance_km
    dists = [d["search_distance_km"] for d in docs]
    assert dists == sorted(dists)


def test_stations_user_lat_lng_only_sorts_by_distance_km():
    # No near_* params → all stations returned with distance_km, sorted asc
    r = requests.get(
        f"{API}/stations",
        params={"lat": 19.06, "lng": 72.83},
        timeout=20,
    )
    assert r.status_code == 200, r.text
    docs = r.json()
    assert isinstance(docs, list) and len(docs) >= 6  # full seed list
    for d in docs:
        assert "distance_km" in d
        # search_distance_km should NOT be present when no near_* given
        assert "search_distance_km" not in d
        assert "outside_radius" not in d
    dists = [d["distance_km"] for d in docs]
    assert dists == sorted(dists)

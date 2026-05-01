"""Iteration 5 regression: seed removed, end-to-end partner→admin→station map appearance."""
import os
import uuid
import pytest
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://power-grid-app.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"


def _login(role: str):
    r = requests.post(f"{API}/auth/dev-login", json={"role": role}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["session_token"]


@pytest.fixture(scope="module")
def tokens():
    return {
        "customer": _login("customer"),
        "partner": _login("partner"),
        "admin": _login("admin"),
    }


def H(t):
    return {"Authorization": f"Bearer {t}"}


# ---- Seed removal ----
def test_stations_returns_empty_or_only_user_created():
    """After iteration 5, DB starts empty; any entries must be from approved apps (partner_id set)."""
    r = requests.get(f"{API}/stations", timeout=15)
    assert r.status_code == 200
    docs = r.json()
    # Every station present must be partner-created (no seeds)
    for s in docs:
        assert s.get("partner_id"), f"Unseeded station found: {s.get('name')} has no partner_id"


# ---- Core auth + existing endpoints still functional ----
def test_auth_dev_login_all_roles(tokens):
    for role, tok in tokens.items():
        r = requests.get(f"{API}/auth/me", headers=H(tok), timeout=15)
        assert r.status_code == 200
        assert r.json()["email"] == f"demo.{role}@voltgo.app"


def test_geocode_bandra():
    r = requests.get(f"{API}/geocode?q=Bandra Mumbai", timeout=20)
    assert r.status_code == 200
    j = r.json()
    assert j.get("found") is True
    assert "lat" in j and "lng" in j


def test_geocode_short_query_400():
    r = requests.get(f"{API}/geocode?q=A", timeout=15)
    assert r.status_code == 400


def test_admin_applications_requires_admin(tokens):
    r = requests.get(f"{API}/admin/applications", headers=H(tokens["admin"]), timeout=15)
    assert r.status_code == 200
    assert isinstance(r.json(), list)
    r2 = requests.get(f"{API}/admin/applications", headers=H(tokens["customer"]), timeout=15)
    assert r2.status_code == 403


def test_partner_apply_under_review(tokens):
    body = {
        "property_name": f"TEST_ITER5_{uuid.uuid4().hex[:6]}",
        "address": "Apply Rd, Mumbai",
        "latitude": 19.07, "longitude": 72.87,
        "parking_capacity": 3, "power_kw": 40.0, "images": [],
    }
    r = requests.post(f"{API}/partner/apply", json=body, headers=H(tokens["partner"]), timeout=15)
    assert r.status_code == 200
    j = r.json()
    assert j["status"] == "under_review"
    assert j["property_name"] == body["property_name"]


# ---- End-to-end: partner applies → admin approves → station on map ----
def test_e2e_partner_apply_admin_approve_station_visible(tokens):
    # Apply
    name = f"TEST_E2E_{uuid.uuid4().hex[:6]}"
    body = {
        "property_name": name,
        "address": "E2E Rd, Mumbai",
        "latitude": 19.06, "longitude": 72.83,
        "parking_capacity": 4, "power_kw": 60.0, "images": [],
    }
    apply_resp = requests.post(f"{API}/partner/apply", json=body, headers=H(tokens["partner"]), timeout=15)
    assert apply_resp.status_code == 200
    aid = apply_resp.json()["application_id"]

    # Approve
    dec = requests.post(
        f"{API}/admin/applications/{aid}/decision",
        json={"status": "approved"}, headers=H(tokens["admin"]), timeout=15,
    )
    assert dec.status_code == 200

    # Station should now appear in public list with partner_id set
    stations = requests.get(f"{API}/stations", timeout=15).json()
    hit = next((s for s in stations if s["name"] == name), None)
    assert hit is not None, f"Approved station {name} not found in /api/stations"
    assert hit["status"] == "active"
    assert hit["partner_id"]
    assert hit["latitude"] == 19.06 and hit["longitude"] == 72.83
    assert "Fast DC" in hit["charger_types"]

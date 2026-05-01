"""VoltGo backend API tests - covers auth, stations, charging, partner, admin, payments."""
import os
import pytest
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://power-grid-app.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"


def _login(role: str):
    r = requests.post(f"{API}/auth/dev-login", json={"role": role}, timeout=20)
    assert r.status_code == 200, r.text
    data = r.json()
    return data["session_token"], data["user"]


@pytest.fixture(scope="module")
def customer():
    tok, user = _login("customer")
    return {"token": tok, "user": user, "h": {"Authorization": f"Bearer {tok}"}}


@pytest.fixture(scope="module")
def partner():
    tok, user = _login("partner")
    return {"token": tok, "user": user, "h": {"Authorization": f"Bearer {tok}"}}


@pytest.fixture(scope="module")
def admin():
    tok, user = _login("admin")
    return {"token": tok, "user": user, "h": {"Authorization": f"Bearer {tok}"}}


# --------- Health & Auth ---------
def test_root():
    r = requests.get(f"{API}/", timeout=15)
    assert r.status_code == 200
    assert r.json().get("ok") is True


def test_dev_login_invalid_role():
    r = requests.post(f"{API}/auth/dev-login", json={"role": "hacker"}, timeout=15)
    assert r.status_code == 400


def test_me_bearer(customer):
    r = requests.get(f"{API}/auth/me", headers=customer["h"], timeout=15)
    assert r.status_code == 200
    assert r.json()["email"] == "demo.customer@voltgo.app"


def test_me_no_auth():
    r = requests.get(f"{API}/auth/me", timeout=15)
    assert r.status_code == 401


# --------- Stations ---------
def test_stations_list_seeded():
    r = requests.get(f"{API}/stations", timeout=15)
    assert r.status_code == 200
    docs = r.json()
    assert isinstance(docs, list) and len(docs) >= 6
    s0 = docs[0]
    for k in ("station_id", "name", "price_per_kwh", "available_slots", "charger_types"):
        assert k in s0


def test_stations_filters():
    r = requests.get(f"{API}/stations?fast_only=true&available_only=true", timeout=15)
    assert r.status_code == 200
    for s in r.json():
        assert "Fast DC" in s["charger_types"]
        assert s["available_slots"] > 0


def test_station_detail_404():
    r = requests.get(f"{API}/stations/does_not_exist", timeout=15)
    assert r.status_code == 404


# --------- Charging full flow ---------
@pytest.fixture(scope="module")
def charging_session(customer):
    stations = requests.get(f"{API}/stations", timeout=15).json()
    sid = stations[0]["station_id"]
    r = requests.post(f"{API}/charging/start", json={"station_id": sid},
                      headers=customer["h"], timeout=15)
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["status"] == "active"
    return s


def test_charging_status_progress(customer, charging_session):
    r = requests.get(f"{API}/charging/{charging_session['session_id']}", headers=customer["h"], timeout=15)
    assert r.status_code == 200
    s = r.json()
    assert "kwh_used" in s and "cost" in s and "elapsed_seconds" in s


def test_charging_stop_and_history(customer, charging_session):
    r = requests.post(f"{API}/charging/{charging_session['session_id']}/stop",
                      headers=customer["h"], timeout=15)
    assert r.status_code == 200
    s = r.json()
    assert s["status"] == "completed"
    assert s["cost"] >= 0.1 * s["price_per_kwh"] - 0.01

    h = requests.get(f"{API}/history", headers=customer["h"], timeout=15)
    assert h.status_code == 200
    ids = [x["session_id"] for x in h.json()]
    assert charging_session["session_id"] in ids


# --------- Payments ---------
def test_payments_checkout(customer, charging_session):
    body = {"charging_session_id": charging_session["session_id"], "origin_url": BASE}
    r = requests.post(f"{API}/payments/checkout", json=body, headers=customer["h"], timeout=30)
    assert r.status_code == 200, r.text
    j = r.json()
    assert "url" in j and j["url"].startswith("http")
    assert "session_id" in j

    # Status polling — main agent replaced emergentintegrations path with stripe SDK
    # + local fallback. Endpoint must return 200 even when proxy can't read session.
    s = requests.get(f"{API}/payments/status/{j['session_id']}", timeout=30)
    assert s.status_code == 200, s.text
    sj = s.json()
    assert "status" in sj and "payment_status" in sj
    assert "amount_total" in sj and "currency" in sj


def test_payments_status_unknown_session_graceful():
    # Unknown session id and no local tx — endpoint must still return 200 defaults.
    r = requests.get(f"{API}/payments/status/cs_test_unknown_xyz_nope", timeout=30)
    assert r.status_code == 200, r.text
    j = r.json()
    assert "status" in j and "payment_status" in j


# --------- Partner ---------
def test_partner_apply_and_status(partner):
    body = {
        "property_name": "TEST_Property",
        "address": "123 Test Rd, Mumbai",
        "latitude": 19.07, "longitude": 72.87,
        "parking_capacity": 4, "power_kw": 50.0,
        "images": [],
    }
    r = requests.post(f"{API}/partner/apply", json=body, headers=partner["h"], timeout=15)
    assert r.status_code == 200
    appd = r.json()
    assert appd["status"] == "under_review"
    s = requests.get(f"{API}/partner/status", headers=partner["h"], timeout=15)
    assert s.status_code == 200
    assert any(a["application_id"] == appd["application_id"] for a in s.json())


def test_partner_dashboard(partner):
    r = requests.get(f"{API}/partner/dashboard", headers=partner["h"], timeout=15)
    assert r.status_code == 200
    j = r.json()
    for k in ("total_earnings", "total_sessions", "weekly", "stations"):
        assert k in j
    assert len(j["weekly"]) == 7


def test_partner_payouts(partner):
    body = {"amount": 500.0, "bank_name": "TEST_Bank", "account_last4": "1234"}
    r = requests.post(f"{API}/partner/payouts", json=body, headers=partner["h"], timeout=15)
    assert r.status_code == 200
    assert r.json()["status"] == "processing"
    lst = requests.get(f"{API}/partner/payouts", headers=partner["h"], timeout=15)
    assert lst.status_code == 200
    assert len(lst.json()) >= 1


# --------- Admin ---------
def test_admin_analytics(admin):
    r = requests.get(f"{API}/admin/analytics", headers=admin["h"], timeout=15)
    assert r.status_code == 200
    for k in ("users", "stations", "sessions", "revenue", "active_sessions", "pending_applications"):
        assert k in r.json()


def test_admin_approve_creates_station(admin, partner):
    # create a fresh app
    body = {
        "property_name": "TEST_AdminApprove",
        "address": "999 Approve Rd, Mumbai",
        "latitude": 19.05, "longitude": 72.85,
        "parking_capacity": 2, "power_kw": 30.0, "images": [],
    }
    appd = requests.post(f"{API}/partner/apply", json=body, headers=partner["h"], timeout=15).json()
    aid = appd["application_id"]
    r = requests.post(f"{API}/admin/applications/{aid}/decision",
                      json={"status": "approved"}, headers=admin["h"], timeout=15)
    assert r.status_code == 200
    # ensure station appears
    stations = requests.get(f"{API}/stations", timeout=15).json()
    assert any(s["name"] == "TEST_AdminApprove" for s in stations)


def test_admin_requires_role(customer):
    r = requests.get(f"{API}/admin/analytics", headers=customer["h"], timeout=15)
    assert r.status_code == 403

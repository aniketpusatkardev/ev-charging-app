"""VoltGo - EV Charging Marketplace Backend"""
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Cookie, Header
from fastapi.responses import JSONResponse, StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import io
import logging
import math
import uuid
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
import httpx

# --- PDF ---
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas

# --- Stripe ---
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, CheckoutSessionRequest,
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="VoltGo API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
logger = logging.getLogger(__name__)

STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY", "sk_test_emergent")

# -------------------- Models --------------------
class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    role: Optional[str] = None  # customer | partner | admin
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Station(BaseModel):
    station_id: str
    name: str
    address: str
    city: str
    latitude: float
    longitude: float
    images: List[str]
    charger_types: List[str]   # ["Fast DC", "Slow AC"]
    max_power_kw: float
    price_per_kwh: float
    available_slots: int
    total_slots: int
    rating: float
    amenities: List[str]
    partner_id: Optional[str] = None
    status: str = "active"     # active | under_review | rejected

class Booking(BaseModel):
    booking_id: str
    user_id: str
    station_id: str
    slot_time: str
    charger_type: str
    status: str = "confirmed"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ChargingSession(BaseModel):
    session_id: str
    user_id: str
    station_id: str
    started_at: datetime
    ended_at: Optional[datetime] = None
    kwh_used: float = 0.0
    cost: float = 0.0
    price_per_kwh: float
    status: str = "active"     # active | completed | paid
    payment_session_id: Optional[str] = None

class PartnerApplication(BaseModel):
    application_id: str
    user_id: str
    property_name: str
    address: str
    latitude: float
    longitude: float
    parking_capacity: int
    power_kw: float
    images: List[str] = []
    status: str = "under_review"  # under_review | approved | rejected
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# -------------------- Auth helpers --------------------
async def get_current_user(
    request: Request,
    session_token: Optional[str] = Cookie(None),
    authorization: Optional[str] = Header(None),
) -> User:
    token = session_token
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        raise HTTPException(status_code=401, detail="Invalid session")
    expires_at = sess["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")

    user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user)

async def require_role(user: User, role: str):
    if user.role != role and user.role != "admin":
        raise HTTPException(status_code=403, detail=f"Requires role: {role}")


def set_session_cookie(response: Response, session_token: str):
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=7 * 24 * 60 * 60,
        path="/",
    )


async def _create_or_update_user(email: str, name: str, picture: Optional[str]) -> dict:
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        await db.users.update_one(
            {"email": email},
            {"$set": {"name": name, "picture": picture}},
        )
        return existing
    uid = f"user_{uuid.uuid4().hex[:12]}"
    doc = {
        "user_id": uid,
        "email": email,
        "name": name,
        "picture": picture,
        "role": None,
        "created_at": datetime.now(timezone.utc),
    }
    await db.users.insert_one(doc.copy())
    return {k: v for k, v in doc.items() if k != "_id"}


async def _create_session(user_id: str) -> str:
    token = f"tok_{uuid.uuid4().hex}"
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc),
    })
    return token


# -------------------- Auth endpoints --------------------
@api_router.post("/auth/session")
async def exchange_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")
    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")
    data = r.json()
    user = await _create_or_update_user(data["email"], data["name"], data.get("picture"))
    token = await _create_session(user["user_id"])
    set_session_cookie(response, token)
    user_fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"user": user_fresh, "session_token": token}


@api_router.post("/auth/dev-login")
async def dev_login(request: Request, response: Response):
    """Test/demo helper: get a session for any role without going through Google."""
    body = await request.json()
    role = body.get("role", "customer")
    if role not in ("customer", "partner", "admin"):
        raise HTTPException(status_code=400, detail="invalid role")
    email = f"demo.{role}@voltgo.app"
    name = f"Demo {role.title()}"
    user = await _create_or_update_user(email, name, None)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"role": role}})
    token = await _create_session(user["user_id"])
    set_session_cookie(response, token)
    user_fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"user": user_fresh, "session_token": token}


@api_router.get("/auth/me")
async def me(user: User = Depends(get_current_user)):
    return user


@api_router.post("/auth/logout")
async def logout(
    response: Response,
    session_token: Optional[str] = Cookie(None),
    authorization: Optional[str] = Header(None),
):
    token = session_token
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


class RoleBody(BaseModel):
    role: str

@api_router.post("/auth/set-role")
async def set_role(body: RoleBody, user: User = Depends(get_current_user)):
    if body.role not in ("customer", "partner"):
        raise HTTPException(status_code=400, detail="invalid role")
    # Admins keep their role
    if user.role == "admin":
        return user
    await db.users.update_one({"user_id": user.user_id}, {"$set": {"role": body.role}})
    fresh = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    return fresh


# -------------------- Stations --------------------
def haversine_km(lat1, lon1, lat2, lon2):
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    return 2 * R * math.asin(math.sqrt(a))


@api_router.get("/stations")
async def list_stations(
    fast_only: bool = False,
    max_price: Optional[float] = None,
    available_only: bool = False,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    near_lat: Optional[float] = None,
    near_lng: Optional[float] = None,
    radius_km: Optional[float] = None,
):
    """
    - lat/lng: user's location (used for the `distance_km` shown on each card)
    - near_lat/near_lng: optional SEARCH CENTER (e.g., geocoded area). Stations are filtered
      to those within `radius_km` of this center.
    - If radius produces zero results, falls back to the nearest 5 to the search center,
      flagged with `outside_radius=True`.
    """
    q: Dict[str, Any] = {"status": "active"}
    if fast_only:
        q["charger_types"] = {"$in": ["Fast DC"]}
    if max_price is not None:
        q["price_per_kwh"] = {"$lte": max_price}
    if available_only:
        q["available_slots"] = {"$gt": 0}
    docs = await db.stations.find(q, {"_id": 0}).to_list(500)

    user_lat = lat
    user_lng = lng
    # If user location is missing but we have a search center, use search center for distance.
    if user_lat is None and near_lat is not None:
        user_lat, user_lng = near_lat, near_lng

    # Compute distance from user to every station
    if user_lat is not None and user_lng is not None:
        for d in docs:
            d["distance_km"] = round(
                haversine_km(user_lat, user_lng, d["latitude"], d["longitude"]), 2
            )
    else:
        for i, d in enumerate(docs):
            d["distance_km"] = round(0.8 + i * 0.6, 2)

    # Apply geo search if provided
    if near_lat is not None and near_lng is not None:
        for d in docs:
            d["search_distance_km"] = round(
                haversine_km(near_lat, near_lng, d["latitude"], d["longitude"]), 2
            )
        r = radius_km if radius_km is not None else 5.0
        in_radius = [d for d in docs if d["search_distance_km"] <= r]
        if in_radius:
            in_radius.sort(key=lambda x: x["search_distance_km"])
            return in_radius
        # fallback: nearest 5 to the search center, marked
        docs.sort(key=lambda x: x["search_distance_km"])
        out = docs[:5]
        for d in out:
            d["outside_radius"] = True
        return out

    # No geo search → sort by distance from user
    docs.sort(key=lambda x: x.get("distance_km", 9999))
    return docs


@api_router.get("/geocode")
async def geocode(q: str):
    """Geocode a free-text place query via OpenStreetMap Nominatim. No key required."""
    if not q or len(q.strip()) < 2:
        raise HTTPException(status_code=400, detail="query too short")
    url = "https://nominatim.openstreetmap.org/search"
    params = {"q": q, "format": "json", "limit": 1, "addressdetails": 0}
    headers = {"User-Agent": "VoltGo/1.0 (contact@voltgo.app)"}
    try:
        async with httpx.AsyncClient(timeout=8.0) as hc:
            r = await hc.get(url, params=params, headers=headers)
        if r.status_code != 200:
            raise HTTPException(status_code=502, detail="geocode upstream error")
        data = r.json()
    except httpx.HTTPError as e:
        logger.warning("geocode failed: %s", e)
        raise HTTPException(status_code=502, detail="geocode failed")
    if not data:
        return {"found": False}
    hit = data[0]
    return {
        "found": True,
        "lat": float(hit["lat"]),
        "lng": float(hit["lon"]),
        "display_name": hit.get("display_name", q),
    }


@api_router.get("/stations/{station_id}")
async def station_detail(station_id: str):
    d = await db.stations.find_one({"station_id": station_id}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="not found")
    return d


# -------------------- Bookings & Charging --------------------
class BookingCreate(BaseModel):
    station_id: str
    slot_time: str
    charger_type: str

@api_router.post("/bookings")
async def create_booking(body: BookingCreate, user: User = Depends(get_current_user)):
    b = Booking(booking_id=f"bk_{uuid.uuid4().hex[:10]}", user_id=user.user_id, **body.dict())
    await db.bookings.insert_one(b.dict())
    return b

@api_router.get("/bookings/my")
async def my_bookings(user: User = Depends(get_current_user)):
    docs = await db.bookings.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return docs


class ChargingStart(BaseModel):
    station_id: str

@api_router.post("/charging/start")
async def charging_start(body: ChargingStart, user: User = Depends(get_current_user)):
    station = await db.stations.find_one({"station_id": body.station_id}, {"_id": 0})
    if not station:
        raise HTTPException(404, "station not found")
    sid = f"cs_{uuid.uuid4().hex[:10]}"
    doc = ChargingSession(
        session_id=sid,
        user_id=user.user_id,
        station_id=body.station_id,
        started_at=datetime.now(timezone.utc),
        price_per_kwh=station["price_per_kwh"],
    ).dict()
    await db.charging_sessions.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.get("/charging/{session_id}")
async def charging_status(session_id: str, user: User = Depends(get_current_user)):
    s = await db.charging_sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "not found")
    # compute progress if active
    if s["status"] == "active":
        started = s["started_at"]
        if isinstance(started, str):
            started = datetime.fromisoformat(started)
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        elapsed = (datetime.now(timezone.utc) - started).total_seconds()
        # simulate ~30 kW charging => kwh = kw * h
        kwh = round((30.0 * elapsed / 3600.0), 3)
        s["kwh_used"] = kwh
        s["cost"] = round(kwh * s["price_per_kwh"], 2)
        s["elapsed_seconds"] = int(elapsed)
    return s


@api_router.post("/charging/{session_id}/stop")
async def charging_stop(session_id: str, user: User = Depends(get_current_user)):
    s = await db.charging_sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "not found")
    started = s["started_at"]
    if isinstance(started, str):
        started = datetime.fromisoformat(started)
    if started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    elapsed = (datetime.now(timezone.utc) - started).total_seconds()
    kwh = round((30.0 * elapsed / 3600.0), 3)
    if kwh < 0.1:
        kwh = 0.1
    cost = round(kwh * s["price_per_kwh"], 2)
    await db.charging_sessions.update_one(
        {"session_id": session_id},
        {"$set": {
            "status": "completed",
            "ended_at": datetime.now(timezone.utc),
            "kwh_used": kwh,
            "cost": cost,
        }}
    )
    updated = await db.charging_sessions.find_one({"session_id": session_id}, {"_id": 0})
    return updated


@api_router.get("/history")
async def history(user: User = Depends(get_current_user)):
    docs = await db.charging_sessions.find(
        {"user_id": user.user_id, "status": {"$in": ["completed", "paid"]}}, {"_id": 0}
    ).sort("started_at", -1).to_list(200)
    # attach station name
    for d in docs:
        st = await db.stations.find_one({"station_id": d["station_id"]}, {"_id": 0, "name": 1, "address": 1})
        d["station_name"] = st["name"] if st else "Station"
        d["station_address"] = st["address"] if st else ""
    return docs


# -------------------- Partner --------------------
class PartnerApply(BaseModel):
    property_name: str
    address: str
    latitude: float
    longitude: float
    parking_capacity: int
    power_kw: float
    images: List[str] = []

@api_router.post("/partner/apply")
async def partner_apply(body: PartnerApply, user: User = Depends(get_current_user)):
    app_doc = PartnerApplication(
        application_id=f"app_{uuid.uuid4().hex[:10]}",
        user_id=user.user_id,
        **body.dict(),
    ).dict()
    await db.partner_applications.insert_one(app_doc.copy())
    app_doc.pop("_id", None)
    # ensure role partner
    await db.users.update_one({"user_id": user.user_id}, {"$set": {"role": "partner"}})
    return app_doc


@api_router.get("/partner/status")
async def partner_status(user: User = Depends(get_current_user)):
    docs = await db.partner_applications.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return docs


@api_router.get("/partner/dashboard")
async def partner_dashboard(user: User = Depends(get_current_user)):
    # find stations owned
    stations = await db.stations.find({"partner_id": user.user_id}, {"_id": 0}).to_list(50)
    station_ids = [s["station_id"] for s in stations]
    sessions = []
    if station_ids:
        sessions = await db.charging_sessions.find(
            {"station_id": {"$in": station_ids}, "status": {"$in": ["completed", "paid"]}},
            {"_id": 0}
        ).to_list(500)
    total_earnings = round(sum(s.get("cost", 0) for s in sessions) * 0.7, 2)  # 70% revenue share
    total_sessions = len(sessions)
    total_kwh = round(sum(s.get("kwh_used", 0) for s in sessions), 2)
    # last 7 days series (mock if empty)
    today = datetime.now(timezone.utc).date()
    weekly = []
    for i in range(6, -1, -1):
        day = today - timedelta(days=i)
        day_sessions = [s for s in sessions if (
            (s.get("started_at") and (
                s["started_at"].date() if isinstance(s["started_at"], datetime)
                else datetime.fromisoformat(s["started_at"]).date()
            ) == day)
        )]
        weekly.append({
            "date": day.isoformat(),
            "earnings": round(sum(x.get("cost", 0) for x in day_sessions) * 0.7, 2),
            "sessions": len(day_sessions),
        })
    return {
        "total_earnings": total_earnings,
        "total_sessions": total_sessions,
        "total_kwh": total_kwh,
        "stations": stations,
        "weekly": weekly,
    }


class PayoutBody(BaseModel):
    amount: float
    bank_name: str
    account_last4: str

@api_router.post("/partner/payouts")
async def create_payout(body: PayoutBody, user: User = Depends(get_current_user)):
    doc = {
        "payout_id": f"po_{uuid.uuid4().hex[:10]}",
        "user_id": user.user_id,
        "amount": body.amount,
        "bank_name": body.bank_name,
        "account_last4": body.account_last4,
        "status": "processing",
        "created_at": datetime.now(timezone.utc),
    }
    await db.payouts.insert_one(doc.copy())
    return {k: v for k, v in doc.items() if k != "_id"}


@api_router.get("/partner/payouts")
async def list_payouts(user: User = Depends(get_current_user)):
    docs = await db.payouts.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return docs


# -------------------- Admin --------------------
@api_router.get("/admin/applications")
async def admin_applications(user: User = Depends(get_current_user)):
    await require_role(user, "admin")
    docs = await db.partner_applications.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return docs


class ApproveBody(BaseModel):
    status: str   # approved | rejected

@api_router.post("/admin/applications/{application_id}/decision")
async def admin_decision(application_id: str, body: ApproveBody, user: User = Depends(get_current_user)):
    await require_role(user, "admin")
    if body.status not in ("approved", "rejected"):
        raise HTTPException(400, "invalid status")
    appd = await db.partner_applications.find_one({"application_id": application_id}, {"_id": 0})
    if not appd:
        raise HTTPException(404, "not found")
    await db.partner_applications.update_one(
        {"application_id": application_id}, {"$set": {"status": body.status}}
    )
    if body.status == "approved":
        # create a station
        station = {
            "station_id": f"stn_{uuid.uuid4().hex[:10]}",
            "name": appd["property_name"],
            "address": appd["address"],
            "city": appd["address"].split(",")[-1].strip() if "," in appd["address"] else "",
            "latitude": appd["latitude"],
            "longitude": appd["longitude"],
            "images": appd.get("images") or [
                "https://images.unsplash.com/photo-1639302610362-4c86747e8680?w=800"
            ],
            "charger_types": ["Fast DC", "Slow AC"],
            "max_power_kw": appd["power_kw"],
            "price_per_kwh": 18.0,
            "available_slots": appd["parking_capacity"],
            "total_slots": appd["parking_capacity"],
            "rating": 4.5,
            "amenities": ["Parking", "WiFi"],
            "partner_id": appd["user_id"],
            "status": "active",
        }
        await db.stations.insert_one(station.copy())
    return {"ok": True}


@api_router.get("/admin/analytics")
async def admin_analytics(user: User = Depends(get_current_user)):
    await require_role(user, "admin")
    users_count = await db.users.count_documents({})
    stations_count = await db.stations.count_documents({"status": "active"})
    sessions = await db.charging_sessions.find({}, {"_id": 0}).to_list(2000)
    revenue = round(sum(s.get("cost", 0) for s in sessions), 2)
    active_now = await db.charging_sessions.count_documents({"status": "active"})
    pending_apps = await db.partner_applications.count_documents({"status": "under_review"})
    return {
        "users": users_count,
        "stations": stations_count,
        "sessions": len(sessions),
        "revenue": revenue,
        "active_sessions": active_now,
        "pending_applications": pending_apps,
    }


@api_router.get("/admin/active-sessions")
async def admin_active(user: User = Depends(get_current_user)):
    await require_role(user, "admin")
    docs = await db.charging_sessions.find({"status": "active"}, {"_id": 0}).to_list(200)
    for d in docs:
        st = await db.stations.find_one({"station_id": d["station_id"]}, {"_id": 0, "name": 1})
        d["station_name"] = st["name"] if st else ""
        u = await db.users.find_one({"user_id": d["user_id"]}, {"_id": 0, "name": 1})
        d["user_name"] = u["name"] if u else ""
    return docs


# -------------------- Payments (Stripe) --------------------
class CheckoutBody(BaseModel):
    charging_session_id: str
    origin_url: str

@api_router.post("/payments/checkout")
async def payments_checkout(body: CheckoutBody, request: Request, user: User = Depends(get_current_user)):
    s = await db.charging_sessions.find_one({"session_id": body.charging_session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "charging session not found")
    amount = float(s.get("cost") or 0)
    if amount < 0.5:
        amount = 0.5  # stripe minimum for test
    amount = round(amount, 2)

    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}/api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)

    origin = body.origin_url.rstrip("/")
    success_url = f"{origin}/payment-return?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin}/payment-return?cancelled=1"

    req = CheckoutSessionRequest(
        amount=amount,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata={
            "user_id": user.user_id,
            "charging_session_id": body.charging_session_id,
        },
    )
    sess = await stripe_checkout.create_checkout_session(req)

    await db.payment_transactions.insert_one({
        "payment_session_id": sess.session_id,
        "user_id": user.user_id,
        "charging_session_id": body.charging_session_id,
        "amount": amount,
        "currency": "usd",
        "payment_status": "initiated",
        "status": "initiated",
        "metadata": req.metadata,
        "created_at": datetime.now(timezone.utc),
    })
    await db.charging_sessions.update_one(
        {"session_id": body.charging_session_id},
        {"$set": {"payment_session_id": sess.session_id}},
    )
    return {"url": sess.url, "session_id": sess.session_id}


@api_router.get("/payments/status/{session_id}")
async def payments_status(session_id: str, request: Request):
    # Fetch via stripe SDK (using same proxy base as the lib for sk_test_emergent).
    # If the proxy can't read back the session (known proxy quirk in test mode), fall
    # back to the locally-tracked transaction status so polling stays graceful.
    import stripe as stripe_sdk
    stripe_sdk.api_key = STRIPE_API_KEY
    if "sk_test_emergent" in STRIPE_API_KEY:
        stripe_sdk.api_base = "https://integrations.emergentagent.com/stripe"

    status = "open"
    payment_status = "unpaid"
    amount_total = 0
    currency = "usd"
    fetched = False
    try:
        sess = stripe_sdk.checkout.Session.retrieve(session_id)
        status = getattr(sess, "status", None) or status
        payment_status = getattr(sess, "payment_status", None) or payment_status
        amount_total = getattr(sess, "amount_total", None) or 0
        currency = getattr(sess, "currency", None) or "usd"
        fetched = True
    except Exception as e:
        logger.warning("stripe status fetch failed (falling back to local tx): %s", e)

    tx = await db.payment_transactions.find_one({"payment_session_id": session_id}, {"_id": 0})
    if tx:
        if not fetched:
            # use locally-tracked status (updated by webhook)
            payment_status = tx.get("payment_status") or "pending"
            status = tx.get("status") or "open"
            amount_total = int(round((tx.get("amount") or 0) * 100))
            currency = tx.get("currency") or "usd"
        if tx.get("payment_status") != "paid":
            await db.payment_transactions.update_one(
                {"payment_session_id": session_id},
                {"$set": {"status": status, "payment_status": payment_status}},
            )
            if payment_status == "paid":
                await db.charging_sessions.update_one(
                    {"session_id": tx["charging_session_id"]},
                    {"$set": {"status": "paid"}},
                )
                # mocked invoice email
                user_doc = await db.users.find_one({"user_id": tx["user_id"]}, {"_id": 0}) or {}
                await _send_invoice_email_mock(
                    user_doc.get("email", ""),
                    f"VG-{tx['charging_session_id'][-8:].upper()}",
                    float(tx.get("amount") or 0),
                )
    return {
        "status": status,
        "payment_status": payment_status,
        "amount_total": amount_total,
        "currency": currency,
    }


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    signature = request.headers.get("Stripe-Signature", "")
    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}/api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    try:
        evt = await stripe_checkout.handle_webhook(body, signature)
    except Exception as e:
        logger.warning("stripe webhook: %s", e)
        return JSONResponse({"ok": False}, status_code=400)
    if evt.payment_status == "paid":
        tx = await db.payment_transactions.find_one({"payment_session_id": evt.session_id}, {"_id": 0})
        if tx and tx.get("payment_status") != "paid":
            await db.payment_transactions.update_one(
                {"payment_session_id": evt.session_id},
                {"$set": {"payment_status": "paid", "status": "completed"}},
            )
            await db.charging_sessions.update_one(
                {"session_id": tx["charging_session_id"]},
                {"$set": {"status": "paid"}},
            )
            user_doc = await db.users.find_one({"user_id": tx["user_id"]}, {"_id": 0}) or {}
            await _send_invoice_email_mock(
                user_doc.get("email", ""),
                f"VG-{tx['charging_session_id'][-8:].upper()}",
                float(tx.get("amount") or 0),
            )
    return {"ok": True}


# -------------------- Invoice (PDF) --------------------
def _build_invoice_pdf(*, invoice_no: str, user: dict, station: dict, session: dict) -> bytes:
    """Generate a clean branded VoltGo invoice PDF (A4)."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    W, H = A4
    GREEN = HexColor("#00E676")
    DARK = HexColor("#0A0A0A")
    TXT = HexColor("#1a1a1a")
    MUTED = HexColor("#777777")
    LINE = HexColor("#dddddd")

    # Top dark header band
    c.setFillColor(DARK)
    c.rect(0, H - 36 * mm, W, 36 * mm, fill=1, stroke=0)
    # Logo block
    c.setFillColor(GREEN)
    c.roundRect(18 * mm, H - 28 * mm, 14 * mm, 14 * mm, 3 * mm, fill=1, stroke=0)
    c.setFillColor(DARK)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(20.5 * mm, H - 22.5 * mm, "⚡")
    c.setFillColor(HexColor("#ffffff"))
    c.setFont("Helvetica-Bold", 22)
    c.drawString(36 * mm, H - 19 * mm, "VoltGo")
    c.setFont("Helvetica", 9)
    c.setFillColor(GREEN)
    c.drawString(36 * mm, H - 24 * mm, "EV Charging Marketplace")
    # INVOICE label right
    c.setFont("Helvetica-Bold", 22)
    c.setFillColor(HexColor("#ffffff"))
    c.drawRightString(W - 18 * mm, H - 19 * mm, "INVOICE")
    c.setFont("Helvetica", 9)
    c.setFillColor(GREEN)
    c.drawRightString(W - 18 * mm, H - 24 * mm, f"#{invoice_no}")

    # Bill to / meta
    y = H - 50 * mm
    c.setFillColor(TXT)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(18 * mm, y, "BILLED TO")
    c.drawRightString(W - 18 * mm, y, "INVOICE DETAILS")
    c.setFont("Helvetica", 11)
    c.setFillColor(TXT)
    c.drawString(18 * mm, y - 6 * mm, user.get("name") or "Customer")
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 9)
    c.drawString(18 * mm, y - 11 * mm, user.get("email") or "")

    # right meta
    started = session.get("started_at")
    if isinstance(started, str):
        try:
            started = datetime.fromisoformat(started)
        except Exception:
            started = datetime.now(timezone.utc)
    if not started:
        started = datetime.now(timezone.utc)
    issued = datetime.now(timezone.utc)
    c.setFillColor(TXT)
    c.setFont("Helvetica", 9)
    c.drawRightString(W - 18 * mm, y - 6 * mm, f"Issued: {issued.strftime('%d %b %Y')}")
    c.drawRightString(W - 18 * mm, y - 11 * mm, f"Session: {session.get('session_id')}")

    # Station card
    box_y = y - 28 * mm
    c.setStrokeColor(LINE)
    c.setLineWidth(0.5)
    c.roundRect(18 * mm, box_y, W - 36 * mm, 22 * mm, 3 * mm, fill=0, stroke=1)
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(22 * mm, box_y + 16 * mm, "CHARGED AT")
    c.setFillColor(TXT)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(22 * mm, box_y + 10 * mm, station.get("name") or "Station")
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 9)
    c.drawString(22 * mm, box_y + 5 * mm, station.get("address") or "")

    # Line item table
    th = box_y - 14 * mm
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(18 * mm, th, "DESCRIPTION")
    c.drawRightString(120 * mm, th, "UNITS")
    c.drawRightString(150 * mm, th, "RATE")
    c.drawRightString(W - 18 * mm, th, "AMOUNT")
    c.setStrokeColor(LINE)
    c.line(18 * mm, th - 2 * mm, W - 18 * mm, th - 2 * mm)

    kwh = float(session.get("kwh_used") or 0)
    rate = float(session.get("price_per_kwh") or 0)
    energy_cost = round(kwh * rate, 2)
    gst = round(energy_cost * 0.18, 2)
    total = round(energy_cost + gst, 2)

    row_y = th - 10 * mm
    c.setFillColor(TXT)
    c.setFont("Helvetica", 10)
    c.drawString(18 * mm, row_y, "EV charging — energy delivered")
    c.drawRightString(120 * mm, row_y, f"{kwh:.2f} kWh")
    c.drawRightString(150 * mm, row_y, f"₹{rate:.2f}")
    c.drawRightString(W - 18 * mm, row_y, f"₹{energy_cost:.2f}")

    # Totals
    ty = row_y - 18 * mm
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 10)
    c.drawRightString(150 * mm, ty, "Subtotal")
    c.drawRightString(W - 18 * mm, ty, f"₹{energy_cost:.2f}")
    c.drawRightString(150 * mm, ty - 6 * mm, "GST (18%)")
    c.drawRightString(W - 18 * mm, ty - 6 * mm, f"₹{gst:.2f}")
    c.setStrokeColor(LINE)
    c.line(110 * mm, ty - 9 * mm, W - 18 * mm, ty - 9 * mm)
    c.setFillColor(TXT)
    c.setFont("Helvetica-Bold", 12)
    c.drawRightString(150 * mm, ty - 15 * mm, "TOTAL")
    c.setFillColor(GREEN if session.get("status") == "paid" else TXT)
    c.setFont("Helvetica-Bold", 14)
    c.drawRightString(W - 18 * mm, ty - 15 * mm, f"₹{total:.2f}")

    # Paid stamp
    if session.get("status") == "paid":
        c.saveState()
        c.translate(W - 60 * mm, ty - 35 * mm)
        c.rotate(-12)
        c.setStrokeColor(GREEN)
        c.setLineWidth(2)
        c.roundRect(0, 0, 40 * mm, 14 * mm, 2 * mm, fill=0, stroke=1)
        c.setFillColor(GREEN)
        c.setFont("Helvetica-Bold", 16)
        c.drawCentredString(20 * mm, 5 * mm, "PAID")
        c.restoreState()

    # Footer
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8)
    c.drawString(18 * mm, 20 * mm, "VoltGo Energy Pvt. Ltd. · GSTIN: 27AAAVO1234X1Z2 · noreply@voltgo.app")
    c.drawString(18 * mm, 16 * mm, "This is a system-generated invoice and does not require a signature.")

    c.showPage()
    c.save()
    buf.seek(0)
    return buf.getvalue()


async def _send_invoice_email_mock(user_email: str, invoice_no: str, total: float):
    """MOCKED email — logs to console; swap with Resend/SendGrid later."""
    logger.info(
        "[MOCK EMAIL] to=%s from=noreply@voltgo.app subject='VoltGo invoice %s — ₹%.2f paid'",
        user_email, invoice_no, total,
    )


@api_router.get("/invoice/{session_id}")
async def get_invoice(session_id: str, user: User = Depends(get_current_user)):
    s = await db.charging_sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "session not found")
    if s["user_id"] != user.user_id and user.role != "admin":
        raise HTTPException(403, "forbidden")
    station = await db.stations.find_one({"station_id": s["station_id"]}, {"_id": 0}) or {}
    user_doc = await db.users.find_one({"user_id": s["user_id"]}, {"_id": 0}) or {}
    invoice_no = f"VG-{session_id[-8:].upper()}"
    pdf_bytes = _build_invoice_pdf(invoice_no=invoice_no, user=user_doc, station=station, session=s)
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{invoice_no}.pdf"'},
    )



# -------------------- Seed data --------------------
SEED_STATIONS = [
    {
        "name": "VoltGo HQ — Bandra",
        "address": "Linking Rd, Bandra West, Mumbai",
        "city": "Mumbai",
        "latitude": 19.0596, "longitude": 72.8295,
        "images": [
            "https://images.unsplash.com/photo-1707758283344-28fcbe00be37?w=1200",
            "https://images.unsplash.com/photo-1639302610362-4c86747e8680?w=1200",
        ],
        "charger_types": ["Fast DC", "Slow AC"],
        "max_power_kw": 60.0, "price_per_kwh": 18.0,
        "available_slots": 3, "total_slots": 4, "rating": 4.8,
        "amenities": ["Café", "WiFi", "Rest Area", "Parking"],
    },
    {
        "name": "GreenGrid — Powai",
        "address": "Hiranandani Gardens, Powai, Mumbai",
        "city": "Mumbai",
        "latitude": 19.1176, "longitude": 72.9060,
        "images": ["https://images.unsplash.com/photo-1707758283240-814ee7fbb33a?w=1200"],
        "charger_types": ["Fast DC"],
        "max_power_kw": 120.0, "price_per_kwh": 22.0,
        "available_slots": 1, "total_slots": 2, "rating": 4.6,
        "amenities": ["Restroom", "Parking"],
    },
    {
        "name": "ChargePoint — BKC",
        "address": "Bandra Kurla Complex, Mumbai",
        "city": "Mumbai",
        "latitude": 19.0680, "longitude": 72.8691,
        "images": ["https://images.pexels.com/photos/36405842/pexels-photo-36405842.jpeg?w=1200"],
        "charger_types": ["Fast DC", "Slow AC"],
        "max_power_kw": 50.0, "price_per_kwh": 16.5,
        "available_slots": 0, "total_slots": 3, "rating": 4.3,
        "amenities": ["Food Court", "Parking"],
    },
    {
        "name": "Ampera — Andheri East",
        "address": "SEEPZ, Andheri East, Mumbai",
        "city": "Mumbai",
        "latitude": 19.1346, "longitude": 72.8697,
        "images": ["https://images.unsplash.com/photo-1639302610362-4c86747e8680?w=1200"],
        "charger_types": ["Slow AC"],
        "max_power_kw": 22.0, "price_per_kwh": 14.0,
        "available_slots": 5, "total_slots": 6, "rating": 4.1,
        "amenities": ["Parking"],
    },
    {
        "name": "VoltGo — Worli",
        "address": "Dr Annie Besant Rd, Worli, Mumbai",
        "city": "Mumbai",
        "latitude": 19.0176, "longitude": 72.8155,
        "images": ["https://images.unsplash.com/photo-1707758283344-28fcbe00be37?w=1200"],
        "charger_types": ["Fast DC", "Slow AC"],
        "max_power_kw": 75.0, "price_per_kwh": 19.5,
        "available_slots": 2, "total_slots": 4, "rating": 4.7,
        "amenities": ["Café", "Lounge", "Parking"],
    },
    {
        "name": "eCharge — Juhu",
        "address": "Juhu Tara Rd, Juhu, Mumbai",
        "city": "Mumbai",
        "latitude": 19.1075, "longitude": 72.8263,
        "images": ["https://images.pexels.com/photos/36405842/pexels-photo-36405842.jpeg?w=1200"],
        "charger_types": ["Slow AC"],
        "max_power_kw": 22.0, "price_per_kwh": 12.0,
        "available_slots": 4, "total_slots": 4, "rating": 4.0,
        "amenities": ["Beach View", "Parking"],
    },
]


@app.on_event("startup")
async def on_startup():
    # seed stations
    count = await db.stations.count_documents({})
    if count == 0:
        for s in SEED_STATIONS:
            doc = {
                "station_id": f"stn_{uuid.uuid4().hex[:10]}",
                "status": "active",
                "partner_id": None,
                **s,
            }
            await db.stations.insert_one(doc.copy())
        logger.info("Seeded %d stations", len(SEED_STATIONS))
    # ensure demo admin user exists
    if not await db.users.find_one({"email": "demo.admin@voltgo.app"}):
        await db.users.insert_one({
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "email": "demo.admin@voltgo.app",
            "name": "Demo Admin",
            "role": "admin",
            "picture": None,
            "created_at": datetime.now(timezone.utc),
        })


@app.on_event("shutdown")
async def shutdown():
    client.close()


# Health
@api_router.get("/")
async def root():
    return {"service": "VoltGo API", "ok": True}


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

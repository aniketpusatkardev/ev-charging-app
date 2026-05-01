# VoltGo — EV Charging Marketplace MVP

## Overview
Two-sided EV charging marketplace: drivers find/book/charge at any station; landowners list properties to host chargers and earn passively. Built as a single Expo SDK 54 app with role-based routing (customer / partner / admin) + FastAPI backend + MongoDB.

## Tech Stack
- **Frontend**: Expo SDK 54, expo-router, React Native, react-native-svg (progress ring)
- **Backend**: FastAPI + Motor (async MongoDB) + Pydantic
- **Auth**: Emergent-managed Google OAuth (+ /api/auth/dev-login for demo/testing)
- **Payments**: Stripe (test key `sk_test_emergent` via `emergentintegrations` proxy + direct stripe SDK fallback for status polling)
- **Theme**: Dark (#0A0A0A base) with electric-green accent (#00E676)

## Implemented Features

### Customer
- Welcome screen with Google login + 3 demo role buttons
- Role picker (after first login)
- Home: pseudo-map header with markers + filterable station list (Fast / Available / search) — **6 seed stations in Mumbai**
- Station detail: hero image, charger types, amenities, slot grid, QR-scan tile, "Book a slot" + "Start charging" CTAs
- Live charging: animated SVG progress ring, kWh/time/cost polled every 2s, Stop → Pay flow
- Payment: Stripe checkout (real `checkout.stripe.com` URL), polling-based payment-return screen with success/cancel/expired states
- History: past sessions, status badges, Pay/Invoice buttons
- Profile: account info, role switching (customer ↔ partner), sign out

### Partner
- Dashboard: total earnings hero card, weekly bar chart, location list with status badges
- 3-step onboarding: property/address → map+photo upload mocks → capacity/power with live earnings estimate
- Payouts: request payout form + payout history list

### Admin
- KPI bento grid (revenue, sessions, users, stations, live now, pending)
- Pending partner applications list with Approve/Reject (approval auto-creates a station)
- Live sessions feed

## Backend Endpoints (`/api/...`)
- Auth: `/auth/session`, `/auth/dev-login`, `/auth/me`, `/auth/logout`, `/auth/set-role`
- Stations: `/stations`, `/stations/{id}` (filters: fast_only, available_only, max_price)
- Bookings: `/bookings`, `/bookings/my`
- Charging: `/charging/start`, `/charging/{id}`, `/charging/{id}/stop`
- History: `/history`
- Partner: `/partner/apply`, `/partner/status`, `/partner/dashboard`, `/partner/payouts`
- Admin: `/admin/analytics`, `/admin/applications`, `/admin/applications/{id}/decision`, `/admin/active-sessions`
- Payments: `/payments/checkout`, `/payments/status/{id}`, `/webhook/stripe`

## Auth (real Google login + dual entry)
- Landing screen has 3 entry points: **"I drive an EV"**, **"I host a property"** (both → real Emergent Google OAuth, role pre-applied via localStorage), and a **DEMO MODE** row (Customer/Partner/Admin instant dev-login, no Google needed).
- Auth callback applies the desired role automatically after the Google flow returns.

## Map / location features
- **Geolocation**: Home screen requests browser geolocation on mount; falls back to Mumbai coords if denied/unavailable. A status pill shows the current state.
- **Area search via Nominatim**: Typing in the search bar (e.g. "Bandra", "Powai", "Delhi") debounces 600 ms, calls `/api/geocode` (free OpenStreetMap), then re-fetches `/api/stations?near_lat=&near_lng=&radius_km=5`.
- **Smart fallback**: If no stations within 5 km of the searched area, backend returns the nearest 5 with `outside_radius:true` and the UI shows: *"No chargers within 5 km of X — showing 5 nearest instead"*.
- **Distance-from-user** is computed server-side via Haversine and shown on every station card.

## Test Status
30/30 backend pytest passing (incl. 6 PDF invoice + 6 geo/search). UI flows verified via Playwright — landing dual CTAs write desired_role to localStorage before Google redirect, area search end-to-end (Bandra → 10 nearby; Delhi → 5-nearest fallback).

## Invoices & email
- **PDF invoices**: Server-side via `reportlab`. `GET /api/invoice/{session_id}` streams a branded `application/pdf` (logo, station, kWh, GST 18%, totals, PAID stamp on paid sessions). Owner-only (admin can fetch any).
- **Email**: MOCKED via `_send_invoice_email_mock()` (logs to backend stderr as `[MOCK EMAIL] to=...`). Fires once on the unpaid → paid transition (idempotent across webhook + local-fallback paths). Swap implementation with Resend/SendGrid by editing one function.
- **Frontend**: `Invoice` button on history items fetches the PDF with auth and opens it in a new tab.

## NOT in MVP (deferred)
- Native react-native-maps (we use a beautiful pseudo-map for preview)
- QR scanner camera integration (UI tile present, not wired)
- Real photo uploads (UI grid is mocked)
- Real email delivery (Resend/SendGrid) — function call site ready, just needs API key + 1-line replacement

## Smart business enhancement
**70% revenue share** model already wired into partner earnings calc — visible in onboarding's live "Est. monthly earnings" card (turns sign-up into a self-qualifying funnel).

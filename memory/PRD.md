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

## Test Status
17/17 backend pytest passing. UI flows verified via Playwright (customer charge flow → real Stripe URL, partner onboarding submit, admin approve).

## NOT in MVP (deferred)
- Native react-native-maps (we use a beautiful pseudo-map for preview)
- QR scanner camera integration (UI tile present, not wired)
- Email invoice PDF generation (button shows "sent" toast)
- Real photo uploads (UI grid is mocked)

## Smart business enhancement
**70% revenue share** model already wired into partner earnings calc — visible in onboarding's live "Est. monthly earnings" card (turns sign-up into a self-qualifying funnel).

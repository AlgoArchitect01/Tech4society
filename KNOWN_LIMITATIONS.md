# FlowCare — Architectural Scope & Known Limitations

This document provides transparent, defensible documentation of platform boundaries, intentional design tradeoffs, and hardware dependencies.

---

## 1. Web Speech Synthesis & Regional Voice Availability
- **Context**: FlowCare uses the browser-standard W3C Web Speech API (`window.speechSynthesis`) to deliver client-side audio navigation across 7 Indian regional languages without recurring cloud API fees.
- **Limitation**: Speech synthesis availability is determined by the client device's installed OS voices. While English, Hindi, and Marathi voices are preinstalled on modern Windows, Android, and macOS systems, certain regional languages (such as Odia or Punjabi on specific desktop Linux/Windows installations) may lack a native TTS voice pack.
- **Architectural Safeguard**: FlowCare implements an intelligent fallback mechanism:
  1. Checks for exact locale match (e.g. `pa-IN`, `or-IN`).
  2. Checks for language prefix match.
  3. If no voice is installed on that machine, FlowCare displays an informative visual banner and never mispronounces regional words using an incompatible English voice.

---

## 2. Real-Time Telemetry & Transport Protocol
- **Context**: Real-time queue updates and display boards synchronize across clients.
- **Design Choice**: The platform utilizes optimized short-polling (3 to 5 second interval) with HTTP ETag / timestamp diffing rather than persistent WebSockets via Django Channels.
- **Justification**: Eliminates requirements for an external Redis broker, reduces deployment complexity for hackathon evaluation, and ensures the entire application runs in a lightweight, self-contained Docker container.
- **Production Roadmap**: For high-volume multi-campus hospitals (>50,000 daily patients), migration to Django Channels with Redis Pub/Sub is architecturally straightforward.

---

## 3. Database Engine & Persistence
- **Context**: FlowCare uses SQLite 3 (`backend/db.sqlite3`) for local development, testing, and single-node Docker deployment.
- **Concurrency Protections**: SQLite write-lock limitations are mitigated using `@transaction.atomic`, `select_for_update()`, and fine-grained transaction boundaries.
- **Production Roadmap**: For high-concurrency multi-hospital clusters, Django's database backend can be switched to PostgreSQL (`psycopg2-binary`) by setting the `DATABASE_URL` environment variable in `docker-compose.yml`.

---

## 4. SMS & WhatsApp Notification Delivery
- **Context**: Patient access tokens and appointment reminders are shared via instant QR code scanning and direct URL links.
- **Design Choice**: External paid SMS gateways (Twilio, Gupshup, Exotel) were intentionally omitted to avoid requiring proprietary API keys, third-party network egress, or paid subscriptions during evaluation.
- **Production Roadmap**: Webhook integration points are provided in `backend/hospital/views.py` (`send_sms_notification`) for rapid production enablement.

---

## 5. Indoor Navigation Hardware Independence
- **Context**: The hospital navigation system uses a 2D topological Dijkstra graph to compute corridor paths, elevator transfers, and wheelchair-accessible routes.
- **Design Choice**: FlowCare purposefully does not require physical Bluetooth Low Energy (BLE) beacons or Ultra-Wideband (UWB) sensors.
- **Justification**: This hardware-independent approach allows public hospitals in low-resource settings to implement digital wayfinding immediately using simple printed QR checkpoint signs at corridor junctions.

---

## 6. Discrete-Event Simulation Model Assumptions
- **Context**: The SimPy engine (`backend/hospital/simulation.py`) provides hypothetical decision-support clearance and wait estimates (`isHypotheticalEstimate: true`).
- **Assumptions**: Simulated service times are bounded (`1–100` counters, `<= 5000` waiting patients, positive mean duration `<= 480` min) and model uniform processing capacity over an adaptive horizon rather than dynamic multi-department stochastic routing feedback loops. Results should be reviewed alongside real-time physical `ServiceCounter` and `Staff` constraints before approving resource changes.

---

## 7. Analytics Page Trend Visualizations & Single-Process Rate Limiting
- **Analytics Charts**: While department KPIs, wait-time comparisons, and counter utilization bars on `/admin/analytics` query live backend endpoints (`/departments/`, `/admin/dashboard/`, `/admin/counters/`), the Hourly Flow Balance area chart uses representative hospital diurnal curve samples where granular historical time-series telemetry is absent.
- **Login Rate Limiter Scope**: Failed login throttling (`10` failures per `60s`) operates per worker process in memory; multi-worker production clusters would benefit from shared Redis cache backing for cross-worker rate limits.

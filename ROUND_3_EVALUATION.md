# FlowCare — Third Round Technical Evaluation & Presentation Guide

**Hackathon:** TECH4SOCIETY 2026  
**Problem Statement:** HD-04 (Digital Hospital Patient Flow & Operational Decision Support System)  
**Official Live Frontend:** https://tech4society.vercel.app/  
**Official Live Backend:** https://flowcare-backend-71z2.onrender.com  
**Repository:** https://github.com/subhransu4/Syntax-Error (Deployment-linked origin: https://github.com/AlgoArchitect01/Tech4society.git)  

---

## 1. Original Problem Statement (HD-04)
Hospitals face severe OPD congestion, fragmented handoffs across reception, consultation, diagnostics, and pharmacy, opaque waiting times for patients and caregivers, and lack of data-driven capacity planning tools for administrators. Patients frequently lose track of where to go next or remain stuck in manual paper queues without real-time visibility.

## 2. Proposed Solution
**FlowCare** is an integrated multi-role Hospital Patient-Flow & Operational Decision Support Platform connecting:
- **Reception & Triage Workstation:** Patient registration, priority assignment, doctor assignment, physical token printing, and QR companion issuance.
- **Individual Doctor Workstation:** Isolated personal queues across Round 1 (Initial), Round 2 (Report Review / Follow-Up), and Round 3 (Final Review & Medical Discharge).
- **Diagnostic Laboratory Workstation:** Routine, Urgent, and STAT diagnostic referrals, per-test `DiagnosticTestOrder` tracking, file upload/protected download, and report finalization.
- **Central Pharmacy Workstation:** Structured `Prescription` & `PrescriptionItem` verification, `DISPENSE` / `PARTIAL` / `UNAVAILABLE` recording, and explicit handover to Final Doctor Review.
- **Patient QR Companion & Caregiver Portal:** Live 7-language accessible status tracker synced to persistent backend `JourneyStage` records, indoor Dijkstra navigation, and authorized discharge summary.
- **Hospital Digital Twin, Congestion Forecast & SimPy What-If Simulator:** Real-time bottleneck telemetry, linear deterministic capacity forecasting, and discrete-event SimPy capacity simulation.

## 3. Complete System Architecture
```
[Patient Smartphone / Staff Browser]
          │ HTTPS (REST / JSON)
          ▼
[Vercel Edge CDN + Reverse Proxy] (https://tech4society.vercel.app/)
  ├── Static React/Vite SPA (/assets/*, SPA fallback -> index.html)
  └── /api/*, /swagger/*, /redoc/*, /health/* ──► [Render Gunicorn WSGI] (https://flowcare-backend-71z2.onrender.com)
                                                           │
                                                           ├── Django REST Framework Views (backend/hospital/views.py)
                                                           ├── SimPy Discrete-Event Engine (backend/hospital/simulation.py)
                                                           ├── OpenAPI 3.0 Spec / Swagger (backend/hospital/openapi.py)
                                                           └── Django ORM ──► SQLite (db.sqlite3) / PostgreSQL (DATABASE_URL)
```

## 4. Actual Technology Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS, Lucide Icons, Recharts, Vitest.
- **Backend:** Python 3.12, Django, Django REST Framework (DRF), Gunicorn, WhiteNoise, SimPy.
- **Database:** SQLite (`db.sqlite3` default; `dj-database-url` PostgreSQL support via `DATABASE_URL`).
- **Hosting & Proxy:** Vercel (SPA + `/api/*` reverse proxy with `Cache-Control: no-store` on `/api/*`), Render (`flowcare-backend`).

## 5. Reasons for Choosing React
- Fast component-driven UI across 7 distinct role portals (`Reception`, `Doctor`, `Lab`, `Pharmacy`, `Admin`, `Patient QR`, `Caregiver`).
- Client-side routing with React Router and lazy-loaded route bundles (`SimulationPage`, `DigitalTwinPage`, `AnalyticsPage`) for rapid mobile QR loading.
- Strong TypeScript contract enforcement (`frontend/src/api/contracts.ts`) matching Django JSON payloads.

## 6. Reasons for Choosing Django
- Built-in ORM migrations (`0001`–`0007`), atomic transactions (`@transaction.atomic`), `UniqueConstraint` concurrency guards, and PBKDF2 password hashing (`django.contrib.auth`).
- Clean DRF `@api_view` endpoints, OpenAPI 3.0 / Swagger / ReDoc support, and seamless integration with Python's `simpy` discrete-event simulation library in the same runtime.

## 7. Reasons for Choosing SQLite Over PostgreSQL for the Prototype
- Zero-configuration, deterministic single-file relational database (`backend/db.sqlite3`) enabling instant local evaluation, automated in-memory `TransactionTestCase` testing, and free-tier deployment without paid managed DB dependencies.
- `settings.py` remains PostgreSQL-ready via `DATABASE_URL` + `dj_database_url` for horizontal production scaling.

## 8. REST API and Protocol Integration
- **Transport:** HTTPS over TLS; JSON request/response payloads (`Content-Type: application/json`), multipart/form-data for diagnostic report uploads.
- **Endpoints:** `GET/POST/PATCH` across `/api/v1/*`, `/health/`, `/swagger/`, `/redoc/`, `/api/v1/openapi.json`.
- **Reverse Proxy:** `vercel.json` proxies `/api/*` to `https://flowcare-backend-71z2.onrender.com/api/*` with `no-store` headers so frontend/backend share origin and avoid stale API caches.
- **Synchronization:** Periodic HTTP polling (every few seconds on staff workstations and Patient QR portal) — no WebSockets are used or claimed.

## 9. Database Architecture and ER Diagram
Core tables implemented in `backend/hospital/models.py`:
```
Department 1──* Doctor 1──1 User
    │             │
    │             *──* DoctorSchedule
    │             1──* Appointment
    1──* Visit ───*──1 Patient
           │
           ├──* JourneyStage (stage_type, order, status)
           ├──* QueueEntry (consultation_round: 1=Initial, 2=FollowUp/ReportReview, 3=FinalReview)
           ├──* DiagnosticReferral 1──* DiagnosticTestOrder (report_file, report_id)
           ├──* Prescription 1──* PrescriptionItem 1──* DispensingRecord
           ├──* EmergencyTransfer
           ├──* Notification
           └──* CaregiverAccess / PatientFeedback
```

## 10. Individual Staff Authentication
- **Models:** `User` (`django.contrib.auth.models.User`), `Doctor` (`OneToOneField`), `Staff` (`OneToOneField`), and `StaffSession` (`token`, `expires_at`, `is_revoked`).
- **Provisioning:** `python manage.py provision_staff_accounts` creates unique usernames and cryptographically random PBKDF2-hashed passwords for all 26 employees (16 Doctors, 2 Receptionists, 3 Lab Staff, 2 Pharmacy Staff, 2 Support Staff, 1 Administrator).
- **Guards:** Role-based access control (`require_roles`) + object-level isolation (doctors see only their own assigned queues; pharmacists cannot alter dosages or medically discharge).

## 11. Complete Patient Journey (7 Connected Stages)
1. **Reception:** Registers patient, creates single persistent `Visit` (`VIS-YYYY-XXXX`), `QueueEntry` (`consultation_round=1`), and 2 initial `JourneyStage` rows (no fake `PENDING` lab placeholder).
2. **Doctor Round 1:** Calls patient, starts consultation, orders Routine/Urgent/STAT diagnostics -> creates `DiagnosticReferral`, `DiagnosticTestOrder` rows, Lab `QueueEntry`, and `DIAGNOSTIC` `JourneyStage`.
3. **Diagnostic Laboratory:** Acknowledges referral, checks in patient, starts service, marks specimen collected (`PROCESSING`), enters findings/uploads report per `DiagnosticTestOrder`, finalizes referral -> creates Doctor Round 2 Follow-Up `QueueEntry`.
4. **Doctor Round 2:** Reviews finalized reports, writes structured `Prescription` + `PrescriptionItem` rows, forwards to Pharmacy.
5. **Central Pharmacy:** Acknowledges Rx, verifies items, records `DISPENSE` / `PARTIAL` / `UNAVAILABLE` (`DispensingRecord`), completes pharmacy, and triggers **"Send for Final Doctor Review"** (`consultation_round=3`).
6. **Doctor Round 3 (Final Review):** Calls patient, reviews lab reports & dispensed meds, enforces premature-discharge blockers (`409` unless resolved or documented `clinicalOverrideReason`), and executes authorized medical discharge.
7. **Discharge & Summary:** Closes open queues, marks `Visit.status = 'COMPLETED'`, `discharge_status = 'AUTHORIZED'`, unlocks dynamic `dischargeSummary` in Patient QR Portal, accepts `PatientFeedback`, and updates Admin metrics & `AuditLog`.

## 12. Diagnostic and Pharmacy Workflows
- **Lab:** `backend/hospital/views.py` (`laboratory_workstation_data`, `laboratory_acknowledge_referral`, `laboratory_check_in`, `laboratory_order_transition`, `laboratory_upload_report`, `download_diagnostic_report`, `laboratory_finalize_and_notify`).
- **Pharmacy:** `pharmacy_workstation_data`, `pharmacy_acknowledge`, `pharmacy_start_verification`, `pharmacy_dispense_item` (blocks dosage mutation with `403`), `pharmacy_complete_prescription`, `pharmacy_send_final_review` (checks doctor availability with `409`).

## 13. Emergency Diagnostic Pathway
- Kept strictly distinct from Emergency Department Transfer (`EMERGENCY_TRANSFER` creates `EmergencyTransfer` + Trauma Bay routing).
- `ROUTINE`, `URGENT`, and `STAT` diagnostic priorities can only be assigned by authorized `DOCTOR` sessions (`403` for receptionists/patients).

## 14. Hospital Digital Twin
- Implemented in `frontend/src/pages/DigitalTwinPage.tsx` fed by live `/api/v1/admin/dashboard/` and `/api/v1/admin/department-metrics/`, displaying real-time waiting counts across 10 lifecycle buckets (`waitingInitialDoctors`, `inConsultation`, `waitingLaboratory`, `diagnosticsInProgress`, `diagnosticReportsPending`, `awaitingReportReview`, `waitingPharmacy`, `medicationDispensingWorkload`, `awaitingFinalReview`, `completedHospitalVisits`).

## 15. SimPy Simulation Algorithm
- **Source:** `backend/hospital/simulation.py` (`evaluate_capacity_scenarios`).
- Uses `simpy.Environment` and `simpy.Resource(env, capacity=counters)` discrete-event queuing simulation.
- Produces exact mathematical baseline & counterfactual queue clearance, average wait, maximum wait, utilization, and queue-over-time series without mutating live operational tables (`isHypotheticalEstimate: true`).

## 16. Congestion Forecasting Algorithm
- **Source:** `backend/hospital/views.py` (`congestion_forecast`).
- Uses linear deterministic arrival-vs-service capacity extrapolation (explicitly non-ML) across departments to flag high-load windows and generate `Recommendation` records for Admin approval.

## 17. Dijkstra Navigation
- **Source:** `frontend/src/utils/hospitalNavigation.ts` (shortest-path indoor wayfinding graph connecting Reception, OPD Rooms, Lab, Pharmacy, and Trauma Bay).

## 18. Multilingual Accessibility (7 Languages)
- **Languages:** English (`en`), Hindi (`hi`), Marathi (`mr`), Punjabi (`pa`), Bengali (`bn`), Telugu (`te`), Odia (`or`).
- **Features:** Section-wise Web Speech API (`window.speechSynthesis`) voice guidance (`frontend/src/utils/speechAssistant.ts`), duplicate/overlap utterance cancellation, graceful fallback when browser voices are unavailable, Easy Mode, Large Text, and strict omission of private diagnoses/medications from spoken prompts.

## 19. Security Architecture
- Server-side `StaffSession` Bearer tokens (`fc_...`) with 12-hour expiry and logout revocation.
- Per-IP+username failed login rate limiting (10 attempts / 60s window).
- Protected diagnostic report downloads (`download_diagnostic_report`) requiring valid staff Bearer token OR matching visit `accessToken`.
- Public queue display (`display/queue/`) strips patient names, phones, and clinical notes.
- Zero hardcoded passwords or `localhost` references in production frontend bundles.

## 20. Live URLs
- **Frontend:** https://tech4society.vercel.app/
- **Backend API Root:** https://flowcare-backend-71z2.onrender.com/api/v1/
- **Health:** https://flowcare-backend-71z2.onrender.com/health/
- **Swagger UI:** https://flowcare-backend-71z2.onrender.com/swagger/
- **ReDoc:** https://flowcare-backend-71z2.onrender.com/redoc/
- **OpenAPI JSON:** https://flowcare-backend-71z2.onrender.com/api/v1/openapi.json

## 21. GitHub Repository
- Submission Repo: https://github.com/subhransu4/Syntax-Error
- Deployment-Linked Origin: https://github.com/AlgoArchitect01/Tech4society.git

## 22. Actual Automated Test Results
- **Django Backend (`python backend\manage.py test hospital.tests -v 2`):** **31/31 passed** (`0` failures, `0` skipped) in `26.831s` after final local fixes.
- **Vitest Frontend (`npm --prefix frontend test -- --run`):** **42/42 passed** (`4` files, `0` failures) in `2.79s`.
- **Production Build (`npm --prefix frontend run build`):** `tsc -b && vite build` succeeded with `0` errors in `2.35s`.

## 23. Actual End-to-End Test Results
- **Canonical 43-Step Lifecycle (`canonical_lifecycle_audit.py`):** Passed end-to-end across Reception -> Doctor Round 1 -> Multi-test Lab -> Doctor Round 2 -> Pharmacy -> Final Doctor Review -> Discharge -> QR Summary -> Feedback -> Admin Dashboard.
- **Live Production E2E (`LIVE_PRODUCTION_E2E=PASSED`):** Verified against `https://tech4society.vercel.app` and `https://flowcare-backend-71z2.onrender.com` across all 7 timeline stages (`VIS-2026-2713`).

## 24. Known Limitations
- Render free-tier deployment uses ephemeral SQLite storage unless a persistent disk or `DATABASE_URL` PostgreSQL instance is attached (data resets on Render redeploy/spin-down).
- Cross-tab synchronization uses periodic HTTP polling rather than WebSockets (typical sync delay equals the polling interval of 3–10 seconds).
- Browser Web Speech API availability for regional Indian languages depends on OS/browser TTS voice packs.

## 25. Future Scalability Roadmap
1. Attach managed PostgreSQL (`DATABASE_URL`) and S3/object storage (`MEDIA_ROOT`) for multi-replica persistence.
2. Add Django Channels / WebSockets for sub-second push updates on waiting room displays.
3. Integrate HL7 FHIR R4 adapters for external LIS/HIS interoperability.

---

## Jury Q&A (Technical Defense)
- **Q: Is SimPy really running or are numbers hardcoded?**  
  **A:** Real discrete-event simulation runs on every `POST /api/v1/simulations/run/` call in `backend/hospital/simulation.py` using `simpy.Environment` and `simpy.Resource`. For 30 patients with 10-min service time, deterministic M/D/c FIFO math gives exact clearance 300/150/100 min and avg waits 145/70/45 min.
- **Q: How do you prevent a pharmacist or receptionist from discharging a patient or ordering STAT labs?**  
  **A:** Every view enforces `require_roles(...)` on server-side `StaffSession` tokens. Only `DOCTOR` can complete consultations, authorize STAT priority, or call `/doctor/visits/<id>/discharge/`.
- **Q: Why didn't the QR portal show stuck pending lab stages before consultation?**  
  **A:** `register_visit` creates only real initial stages (`Registration` + `Consultation`). Diagnostic/Pharmacy/Final Review `JourneyStage` rows are created dynamically only when a doctor orders them.

---

## Live Demonstration Scripts

### 5-Minute Express Demo
1. **Problem & Live Site (0:30):** Open `https://tech4society.vercel.app/` -> show clean Clinical UI & public queue privacy.
2. **Reception + Smartphone QR (1:00):** Login as Reception -> register synthetic patient -> scan/open QR link on phone/second tab.
3. **Doctor Round 1 -> STAT/Urgent Lab (1:00):** Login as `dr.mehta` -> Call -> Start -> Order CBC -> show QR updates to Diagnostic Lab.
4. **Lab -> Doctor Round 2 -> Pharmacy -> Final Review & Discharge (1:30):** Finalize CBC -> Prescribe -> Dispense & Send Final Review -> Discharge -> show completed QR summary.
5. **Digital Twin & SimPy Simulation (1:00):** Login as `admin` -> Digital Twin -> What-If Simulation (30 patients, 10 min, 1 vs 3 counters = 300->100 min) + Swagger UI (`/swagger/`).

### 10-Minute Full Evaluation Demo
Follow the exact sequence: Problem Statement -> Live Website -> Reception Registration -> Smartphone QR Access -> Individual Doctor Dashboard -> Diagnostic Laboratory (Upload/Finalize) -> Report Review -> Pharmacy (Item Dispense + Final Review Handover) -> Final Doctor Consultation -> Discharge & Visit Summary -> Digital Twin (10 Live Buckets) -> Congestion Forecasting -> What-If Simulation (Mathematical Reference Check) -> Swagger APIs (`/swagger/`) -> Database Evidence -> GitHub Source Code.

### Offline Backup Demonstration Plan
If conference Wi-Fi fails, run locally from repo root without misrepresenting it as cloud execution:
1. Terminal 1: `cd backend && python manage.py runserver 0.0.0.0:8000`
2. Terminal 2: `cd frontend && npm run dev -- --host 0.0.0.0 --port 5173`
3. Use `http://localhost:5173` with `local_creds.json` (kept strictly outside Git).

# FlowCare — Final Engineering Closure & Release Candidate Report

**Project:** FlowCare — Digital Hospital Patient Flow & Operational Decision Support System  
**Event / Problem Statement:** TECH4SOCIETY 2026 — HD-04  
**Release Date:** 29 November 2026  
**Local Base Commit:** `8cb9a1b` (`main` / `origin/main`, with uncommitted Release Candidate hardening edits ready for staging/commit)  
**Submission Repository Note:** `syntax-error/main` (`https://github.com/subhransu4/Syntax-Error.git`) is currently at `85dbf2e` (`15` commits behind `origin/main` before committing these release candidate fixes).

---

## 1. Executive Release Readiness Summary

All release-blocking P0/P1 findings uncovered during code inspection and security review were resolved and verified locally:

1. **Authentication & Session Security (`backend/hospital/views.py`, `models.py`, `seed_demo.py`, `AuthContext.tsx`, `ProtectedRoute.tsx`)**:
   - Eliminated hardcoded demo password bypasses in `auth_login` and removed the `defaultUser` (`ADMINISTRATOR`) fallback and unvalidated client-side bypasses.
   - Implemented DB-persisted cryptographic `StaffSession` tokens (`0006_staffsession_and_more.py`, 12-hour TTL), `/api/v1/auth/logout/` revocation, session validation via `/api/v1/auth/me/` (returning HTTP `401` on invalid/expired/revoked tokens), `is_active` enforcement (`403`), and login brute-force throttling (`429` after 10 failed attempts in 60s).
   - Fixed page-refresh blank/flash redirects in `ProtectedRoute.tsx` via `isLoadingSession` guard.
2. **Strict Role-Based & Ownership Enforcement (`require_roles`)**:
   - Locked registration (`RECEPTIONIST`/`ADMINISTRATOR`), consultation completion & specialist referrals (`DOCTOR` owning the visit), STAT/routine laboratory processing (`LAB_STAFF`), pharmacy dispensing (`PHARMACY_STAFF`), and administrative resource/account controls (`ADMINISTRATOR`).
   - Added `/api/v1/admin/staff-accounts/` backend endpoint + `AdminDashboardPage.tsx` **Employee Accounts** tab for viewing all 26 doctor/staff accounts, activating/deactivating users (revoking sessions), and one-time password rotation.
3. **Clinical & Operational Bug Fixes**:
   - Fixed `NameError: serialize_service_counter` crash in `laboratory_workstation_data` (`views.py`).
   - Fixed `admin_counters` AttributeError (`dept.total_waiting`) and invalid `AuditLog.objects.create(...)` keyword usage.
   - Replaced hardcoded/mock metrics in `admin_dashboard`, `PharmacyPage.tsx`, `AnalyticsPage.tsx`, `AppointmentBookingPage.tsx`, and `SimulationPage.tsx` with live database queries and dynamic chart/time-series computation.
   - Enforced DB-level `UniqueConstraint` (`unique_active_appointment_slot`) on `Appointment` and verified multi-threaded double-booking protection (`409 Conflict`).
   - Validated SimPy boundary inputs (`400` on invalid bounds, clean `0`-minute zero-patient output, `isHypotheticalEstimate: true`) and fixed `doctor_queue` N+1 query scaling (`1054.21 ms` -> `39.18 ms` at 500 patients).

---

## 2. HD-04 Requirement Traceability Matrix

| HD-04 Requirement | Implemented Solution (Verified Files) | Verification Method |
| :--- | :--- | :--- |
| Patient Registration & Token Generation | `views.py:register_visit`, `ReceptionPage.tsx`, `PhysicalQueueTicketModal.tsx` | Django `TestCase`, HTTP E2E |
| Dynamic Queue & Wait-Time Estimation | `views.py:department_queue`, `doctor_queue`, `simulation.py` | Django `TestCase`, Benchmark |
| Real-Time Patient Journey Portal | `views.py:patient_portal`, `PatientPortalPage.tsx` (isolated token access) | Django `TestCase`, HTTP E2E |
| Dedicated Emergency Trauma Pathway | `DEP-EMERG` isolation (`register_visit`, `complete_consultation`), `EmergencyTransfer` | Django `TestCase`, HTTP E2E |
| Individual Doctor Workstations & Referrals | `DoctorDashboardPage.tsx`, `DiagnosticReferral`, STAT/URGENT Lab handshake | Django `TestCase`, HTTP E2E |
| Central Pharmacy Closure | `views.py:pharmacy_dispense`, `PharmacyPage.tsx` (dynamic queue selection) | Django `TestCase`, HTTP E2E |
| Anonymized TV Display & Audio Chimes | `views.py:public_queue_display`, `PublicQueueDisplayPage.tsx` (zero PII) | Django `TestCase`, HTTP E2E |
| 7-Language Accessibility & Caregiver Portal | `IndoorNavigationModal.tsx` (Dijkstra + TTS), `CaregiverPortalPage.tsx` | Vitest (17 tests), HTTP E2E |
| SimPy Discrete-Event Optimization & Forecast | `simulation.py`, `SimulationPage.tsx`, `views.py:congestion_forecast` | Deterministic 300/150/100 tests |
| Admin Governance & Account RBAC | `AdminDashboardPage.tsx`, `StaffSession`, `admin_staff_accounts`, `AuditLog` | Django RBAC tests (401/403/429) |

---

## 3. Verification Summary

| Check | Scope / Details | Result |
| :--- | :--- | :--- |
| Frontend Unit Tests | `npm --prefix frontend test -- --run` (4 files) | **40 / 40 Passed** (`3.30s`) |
| TypeScript & Vite Build | `npm --prefix frontend run build` (`tsc -b && vite build`) | **0 Errors** (`2.22s`) |
| Django System & Migrations | `manage.py check` & `makemigrations --check --dry-run` | **0 Issues / 0 Drift** |
| Backend Automated Suite | `manage.py test hospital.tests -v 2` | **29 / 29 Passed** (`26.383s`) |
| Integrated HTTP + Vite Proxy E2E | Scenarios A–H vs `127.0.0.1:8000` & `127.0.0.1:5173` | **All 8 Blocks Passed** |
| Clean Install Check | Temp dir: `check`, `migrate`, `seed_demo`, `provision_staff_accounts`, `collectstatic` | **Exit 0** (26 accounts, 157 static) |
| Synthetic Load Benchmark | Isolated DB at 50 / 200 / 500 patients | **SimPy <= 3.67ms, Queue API <= 39.18ms** |
| Compliance Word Scan | `git grep -inE "HIPAA\|DISHA\|CFR"` across code & docs | **0 Unverified Claims** |
| Browser Subagent (Chrome DevTools) | `http://localhost:5173/` interactive DOM check | **Blocked** (`DevToolsActivePort` absent) |

---

## 4. Release Candidate Deployment Readiness Notes

- New database migration `backend/hospital/migrations/0006_staffsession_and_more.py` adds the `StaffSession` table and `unique_active_appointment_slot` partial unique index; `render.yaml` / `backend/build.sh` runs `python manage.py migrate` and `seed_demo` idempotently.
- Production `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=False`, `ALLOWED_HOSTS`, and Render PostgreSQL `DATABASE_URL` environment variables must remain configured in Render before deploy (`manage.py check --deploy` flags expected local-dev warnings when `DJANGO_DEBUG=True`).
- After deploying migration `0006` to production, run `python manage.py provision_staff_accounts --reset-passwords --output <secure_local_path>` on the target environment so every doctor/staff user holds fresh hashed credentials.

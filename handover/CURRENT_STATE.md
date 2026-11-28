# FlowCare — Current Implementation State

## 1. Feature Matrix by Module

| Module / Screen | Implementation Status | Verified Against Backend | Notes |
| :--- | :--- | :--- | :--- |
| **Landing Page (`/`)** | Complete | Yes | Hero section, 4 platform pillars, quick routing |
| **Authentication (`/login`)** | Complete | Yes | Role-based login, 5 demo account quick-buttons |
| **Role-Based Guards (`ProtectedRoute`)** | Complete | Yes | Enforces role permissions on all staff routes |
| **Reception & Triage (`/reception`)** | Complete | Yes | Patient registration, Zod validation, QR code token |
| **Patient Mobile Portal (`/patient/visit/:token`)** | Complete | Yes | Live token, wait time, journey timeline, alerts |
| **Doctor Workstation (`/doctor`)** | Complete | Yes | Queue list, call patient, clinical notes, lab referral |
| **Diagnostic Lab (`/laboratory`)** | Complete | Yes | Sample collection, results upload, congestion alert |
| **Central Pharmacy (`/pharmacy`)** | Complete | Yes | Prescription checklist, dispensing, visit complete |
| **Discharge Sheet Modal** | Complete | Yes | Printable clinical discharge summary |
| **Executive Dashboard (`/admin`)** | Complete | Yes | Hospital KPIs, department load, wait times |
| **Digital Twin (`/admin/digital-twin`)** | Complete | Yes | 2D SVG topology, active queue counts, node inspection |
| **Capacity Simulation (`/admin/simulation`)** | Complete | Yes | SimPy discrete-event runs, 3 scenario cards |
| **Resource Manager (`/admin/resources`)** | Complete | Yes | Counter toggles, staff roster by department |
| **Recommendations Engine (`/admin/recommendations`)**| Complete | Yes | Accept/reject resource reallocation workflows |
| **Operational Analytics (`/admin/analytics`)** | Complete | Yes | Hourly inflow, utilization rates, wait analytics |

---

## 2. Authentication State

### Implemented
- **Frontend Context:** `AuthContext.tsx` handles user state, token persistence in `localStorage`, and role switching.
- **Axios Interceptor:** `api/client.ts` attaches `Authorization: Bearer <token>` to outgoing requests.
- **Route Guards:** `ProtectedRoute.tsx` guards `/reception`, `/doctor`, `/laboratory`, `/pharmacy`, and all `/admin/*` routes.
- **Demo Quick-Logins:**
  - Administrator: `admin@flowcare.hospital`
  - Doctor: `dr.mehta@flowcare.hospital`
  - Lab Technician: `arun.lab@flowcare.hospital`
  - Receptionist: `priya.reception@flowcare.hospital`
  - Pharmacist: `sunita.pharmacy@flowcare.hospital`
- **Interactive Role Switcher:** Dropdown in `StaffLayout.tsx` enables switching profiles during live evaluation.
- **Backend Login:** `POST /api/v1/auth/login/` returns staff profile, department, and auth token.

### Pending / Optional Enhancements
- Standard DRF endpoints currently use `AllowAny` to ensure zero friction during hackathon evaluation. Integrating `rest_framework_simplejwt` token validation is optional and can be enabled if strict API-level enforcement is desired.

---

## 3. Database State
- **Engine:** SQLite 3 (`backend/db.sqlite3` — 294 KB).
- **Schema:** 10 models (Department, Doctor, ServiceCounter, Staff, Patient, Visit, JourneyStage, QueueEntry, Recommendation, Notification).
- **Migrations:** `0001_initial.py` applied.
- **Seed Data:**
  - 4 Departments: Reception & Triage, General Medicine, Diagnostic Laboratory, Central Pharmacy.
  - 3 Registered Doctors: Dr. Ramesh Mehta, Dr. Priya Nair, Dr. Vikram Anand.
  - 5 Service Counters: Phlebotomy-1 (Active), Phlebotomy-2 (Standby), Phlebotomy-3 (Standby), Dispense-1 (Active), Registration-1 (Active).
  - 3 Roster Staff members.
  - 31 Patients: Demo patient Rahul Sharma (PT-1001, VIS-2026-0001, Token GM-024) + 30 queued laboratory patients triggering the bottleneck scenario.
  - 1 Active Recommendation: REC-001 (Add 2 phlebotomy counters to resolve 150 min delay).

---

## 4. Known Bugs & Resolution Log
1. **`models.Sum` missing import in `views.py`**:
   - *Issue:* Line 457 called `models.Sum` without importing `models` from `django.db`.
   - *Status:* **Resolved**. Imported `from django.db import models`. Tested and verified via `Invoke-RestMethod`.
2. **Vitest EPERM on OneDrive directory cache**:
   - *Issue:* Windows OneDrive occasionally locks `.vitest/cache` during rm operations.
   - *Status:* **Resolved**. Vitest commands must run with `--no-cache` flag (`npx vitest run --no-cache`).
3. **Rolldown chunking syntax**:
   - *Issue:* Vite 8 uses Rolldown which rejects object-literal `manualChunks`.
   - *Status:* **Resolved**. Configured function-based `manualChunks(id: string)` in `vite.config.ts`.

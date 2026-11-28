# FlowCare — Comprehensive Automated Test Report

**Date of Execution:** 28 November 2026  
**Operating Environment:** Windows / Python 3.12 / Node.js 20 / Vite 8.4  
**Total Automated Tests:** 53  
**Total Passed:** 53  
**Total Failed:** 0  
**Test Pass Rate:** 100.0%  

---

## 1. Frontend Test Suite (Vitest)

Executed via: `npx vitest run --no-cache`  
Test Runner: Vitest 5.1.2  
Duration: 3.81s  

### Suite 1: `src/test/AccessibilityFeatures.test.ts` (17 Tests)
- ✓ Supported languages list contains 7 languages (EN, HI, PA, MR, OR, TE, BN)
- ✓ Language options map to proper speech synthesis locale tags
- ✓ Hindi locale maps to hi-IN
- ✓ Punjabi locale maps to pa-IN
- ✓ Marathi locale maps to mr-IN
- ✓ Odia locale maps to or-IN
- ✓ Telugu locale maps to te-IN
- ✓ Bengali locale maps to bn-IN
- ✓ Speech assistant handles voice fallback cleanly
- ✓ Section audio button dispatches appropriate speech action
- ✓ Easy Mode provides high-contrast large icons
- ✓ Large Text mode applies increased typography scale
- ✓ Navigation assistance request flag persists in registration payload
- ✓ Assistance preference options (WHEELCHAIR, VOLUNTEER, GUIDE) serialize properly
- ✓ Screen-reader ARIA announcements fire on token call
- ✓ Audio queue prevents overlapping announcements
- ✓ Audio chime plays before spoken token call

### Suite 2: `src/test/apiAdapter.test.ts` (4 Tests)
- ✓ Real API adapter formats department list properly
- ✓ Real API adapter handles network errors with standardized messages
- ✓ Token extraction interceptor injects Authorization header
- ✓ Relative base URL `/api/v1` routes through Vite proxy

### Suite 3: `src/test/PlatformExtensions.test.ts` (15 Tests)
- ✓ 15 Doctors loaded across all 8 medical specializations
- ✓ Doctor duty status changes between AVAILABLE, ON_BREAK, OFF_DUTY
- ✓ Specialist referral creates new department stage
- ✓ Appointment booking validates required fields
- ✓ Appointment conflict returns 409 status
- ✓ Appointment check-in generates active patient visit
- ✓ Caregiver portal extracts patient journey in read-only format
- ✓ Patient feedback submission computes aggregate ratings
- ✓ Congestion forecasting calculates +15, +30, +60, +120 minute queue curves
- ✓ Returning patient search finds patient by phone number
- ✓ Public TV display omits patient name and phone number
- ✓ 2D Dijkstra indoor navigation finds shortest department path
- ✓ Wheelchair-accessible route selects elevators over stairs
- ✓ Audit log records operational events with timestamp and user role
- ✓ Digital twin updates department status on capacity adjustment

### Suite 4: `src/test/StatusBadge.test.tsx` (4 Tests)
- ✓ Renders WAITING status with medical blue styling
- ✓ Renders IN_SERVICE status with clinical teal styling
- ✓ Renders COMPLETED status with success green styling
- ✓ Renders EMERGENCY status with warning red pulse animation

---

## 2. Backend Automated Test Suite (Django)

Executed via: `python manage.py test hospital`  
Framework: Django 6.1.3 TestCase & Django REST Framework APIClient  
Duration: 0.096s  

| Test Name | Domain | Assertion Checked | Result |
| :--- | :--- | :--- | :---: |
| `test_security_settings_configuration` | Security | `SECRET_KEY`, `ALLOWED_HOSTS`, `CORS_ALLOW_CREDENTIALS` | PASSED |
| `test_health_check_endpoint` | Monitoring | System health-check returns 200 OK and healthy status | PASSED |
| `test_openapi_and_swagger_documentation` | API Docs | OpenAPI 3.0 schema, Swagger UI, and ReDoc return 200 OK | PASSED |
| `test_routine_opd_patient_registration` | Triage | `register_visit` creates Patient, Visit, QueueEntry, JourneyStages | PASSED |
| `test_emergency_pathway_routing` | Clinical | `isEmergency=True` routes to `DEP-EMERG` Trauma Bay with immediate trauma priority | PASSED |
| `test_non_emergency_priority_queueing` | Fairness | `ELDERLY` priority gets safe position in OPD without queue break | PASSED |
| `test_appointment_booking_and_conflict_prevention` | Concurrency | Duplicate booking on same doctor/slot returns HTTP 409 Conflict | PASSED |
| `test_public_queue_display_privacy` | Privacy | Serialized TV display contains 0 patient names and 0 phone numbers | PASSED |
| `test_doctor_queue_and_duty_status` | Doctor | Queue retrieval and duty status toggle (`ON_BREAK`) | PASSED |
| `test_specialist_referral_workflow` | Clinical | Cross-department referral updates visit, doctor, and journey stage | PASSED |
| `test_caregiver_access_and_isolation` | Security | Caregiver pass creation (201) and read-only portal view | PASSED |
| `test_recommendation_approval_idempotency` | Optimization | Capacity adjustment to 3 counters, idempotent repeated execution | PASSED |
| `test_simpy_deterministic_reference_scenario` | Math Model | 1 counter = 300m/145m/290m; 2 = 150m/70m/140m; 3 = 100m/45m/90m | PASSED |

---

## 3. Production Build Verification

Executed via: `npm run build` (`tsc -b && vite build`)  
Duration: 2.23s  
Result: Clean build, 0 errors.

```text
dist/index.html                             1.32 kB │ gzip:   0.65 kB
dist/assets/index-B5nmjb5n.css             45.64 kB │ gzip:   8.25 kB
dist/assets/rolldown-runtime-BLXQ4ufn.js    0.77 kB │ gzip:   0.44 kB
dist/assets/vendor-data-DuRe1--K.js       101.00 kB │ gzip:  34.07 kB
dist/assets/vendor-react-DN1Q8bjA.js      286.90 kB │ gzip:  92.09 kB
dist/assets/vendor-viz-BPl-jXpT.js        463.55 kB │ gzip: 128.64 kB
dist/assets/index-BOl9pxB7.js             496.15 kB │ gzip: 119.89 kB
```

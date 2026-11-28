# FlowCare — Backend Technical Evaluation & Jury Demonstration Guide

**Project:** FlowCare (Problem Statement HD-04 — TECH4SOCIETY 2026)  
**Target Audience:** Hackathon Technical Evaluators, System Architects & Backend Judges  
**Official Production Backend:** `https://flowcare-backend-71z2.onrender.com`  
**Official Production Frontend:** `https://tech4society.vercel.app`  
**Official GitHub Repository:** `https://github.com/subhransu4/Syntax-Error`  
**Backend Stack:** Python 3.12 / Django 6.1.3 / Django REST Framework 3.18.3 / Gunicorn / WhiteNoise / SimPy 4.1.2  
**API Documentation:** Interactive Swagger UI at [https://flowcare-backend-71z2.onrender.com/swagger/](https://flowcare-backend-71z2.onrender.com/swagger/) | ReDoc at [https://flowcare-backend-71z2.onrender.com/redoc/](https://flowcare-backend-71z2.onrender.com/redoc/)  

---

## 1. Quick Verification Probes (Live Cloud & Terminal curl)

Judges can execute these live HTTP requests directly against our production Render backend:

### Probe 1: System Health Check
Verifies database responsiveness, connection pools, and SimPy runtime execution:
```bash
curl -X GET https://flowcare-backend-71z2.onrender.com/health/
```
*(Or locally: `curl -X GET http://127.0.0.1:8000/health/`)*

**Expected Response (200 OK)**:
```json
{
  "status": "healthy",
  "timestamp": "2026-11-28T22:24:11.293Z",
  "version": "1.0.0",
  "database": "healthy",
  "services": {
    "database": "healthy",
    "simulationEngine": "healthy",
    "cache": "operational"
  }
}
```

### Probe 2: OpenAPI 3.0 Specification
Retrieves the machine-readable OpenAPI schema:
```bash
curl -X GET https://flowcare-backend-71z2.onrender.com/api/v1/openapi.json
```
- Or open interactive **Swagger UI**: [https://flowcare-backend-71z2.onrender.com/swagger/](https://flowcare-backend-71z2.onrender.com/swagger/)
- Or open **ReDoc Documentation**: [https://flowcare-backend-71z2.onrender.com/redoc/](https://flowcare-backend-71z2.onrender.com/redoc/)

---

## 2. Testing Concurrency & Double-Booking Prevention

FlowCare implements optimistic locking and transaction atomicity (`@transaction.atomic`) to prevent duplicate clinic reservations.

### Test Step 1: Book Slot
```bash
curl -X POST http://127.0.0.1:8000/api/v1/appointments/book/ \
  -H "Content-Type: application/json" \
  -d '{
    "patientName": "Sunil Verma",
    "patientPhone": "+91 98111 00001",
    "departmentId": "DEP-GM",
    "doctorId": "DOC-001",
    "appointmentDate": "2026-12-10",
    "timeSlot": "09:30 AM",
    "symptoms": "Follow-up consultation",
    "priority": "ROUTINE"
  }'
```
*Result*: Returns `201 Created` with booking reference (e.g. `APT-12345`).

### Test Step 2: Attempt Colliding Booking
Execute the exact same payload for a different patient at the identical doctor, date, and slot:
```bash
curl -X POST http://127.0.0.1:8000/api/v1/appointments/book/ \
  -H "Content-Type: application/json" \
  -d '{
    "patientName": "Pooja Sharma",
    "patientPhone": "+91 98222 00002",
    "departmentId": "DEP-GM",
    "doctorId": "DOC-001",
    "appointmentDate": "2026-12-10",
    "timeSlot": "09:30 AM",
    "symptoms": "Fever checkup",
    "priority": "ROUTINE"
  }'
```
*Result*: Returns **`409 Conflict`**:
```json
{
  "error": {
    "message": "Time slot 09:30 AM on 2026-12-10 is already reserved for Dr. Ramesh Mehta. Please select an alternate slot."
  }
}
```

---

## 3. Dedicated Emergency Pathway Verification

Clinical protocol requires isolating true life-threatening trauma from routine outpatient queues:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/visits/register/ \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "Emergency Patient Case",
    "age": 62,
    "gender": "MALE",
    "contactPhone": "+91 99999 11111",
    "visitReason": "Acute cardiac arrest / severe chest pain",
    "departmentId": "DEP-GM",
    "isEmergency": true,
    "priority": "EMERGENCY"
  }'
```

### Architectural Assertions:
1. Destination is routed to **`DEP-EMERG`** (*Emergency & Trauma Bay, Ground Floor Red Wing*), not General Medicine.
2. Doctor assigned is **Dr. Alok Verma (Trauma Lead)**.
3. Token prefix issued is **`EMERG-0XX`**.
4. Initial journey stage is **`Emergency Triage & Rapid Assessment`** (completed immediately).
5. Audit log records **`EMERGENCY_PATHWAY_ACTIVATED`** with timestamp.
6. **Routine General Medicine OPD queues remain unaffected**, ensuring clinical fairness.

---

## 4. Deterministic SimPy Simulation Model Verification

Evaluators can run the discrete-event capacity engine directly in Python:

```bash
cd backend
python -c "
from hospital.simulation import evaluate_capacity_scenarios
res = evaluate_capacity_scenarios(waiting_patients=30, service_duration_mean=10.0)
print('1 Counter  Clearance:', res['baseline']['queue_clearance_minutes'], 'min (Avg wait:', res['baseline']['avg_wait_time_minutes'], 'min)')
print('2 Counters Clearance:', res['proposed_scenarios'][0]['queue_clearance_minutes'], 'min (Avg wait:', res['proposed_scenarios'][0]['avg_wait_time_minutes'], 'min)')
print('3 Counters Clearance:', res['proposed_scenarios'][1]['queue_clearance_minutes'], 'min (Avg wait:', res['proposed_scenarios'][1]['avg_wait_time_minutes'], 'min)')
"
```

**Verified Mathematical Proof**:
- 1 Counter: $\text{Clearance} = 300\text{ min}$, $\text{Avg Wait} = 145\text{ min}$, $\text{Max Wait} = 290\text{ min}$
- 2 Counters: $\text{Clearance} = 150\text{ min}$, $\text{Avg Wait} = 70\text{ min}$, $\text{Max Wait} = 140\text{ min}$
- 3 Counters: $\text{Clearance} = 100\text{ min}$, $\text{Avg Wait} = 45\text{ min}$, $\text{Max Wait} = 90\text{ min}$
- Tri-counter reallocation achieves an exact **66.7% wait time reduction**.

---

## 5. Automated Backend Test Execution

```bash
cd backend
python manage.py test hospital
```
- **13 Automated Backend Tests Passing in 0.095s**
- Covers security settings, health check, OpenAPI specs, registration, emergency pathway, non-emergency priority, appointment double-booking locks, public queue privacy, doctor queues, specialist referrals, caregiver isolation, recommendation approval, and SimPy deterministic scenarios.

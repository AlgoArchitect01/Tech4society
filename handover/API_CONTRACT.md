# FlowCare — Implemented API Contract Specification

Base URL: `http://localhost:8000/api/v1`

All responses follow standard JSON serialization.

---

## 1. Authentication Endpoints

### Staff Login
- **Endpoint:** `POST /auth/login/`
- **Request Body:**
  ```json
  {
    "username": "dr.mehta@flowcare.hospital",
    "password": "HospitalPass2026!"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "token": "flowcare-django-drf-token-9883",
    "user": {
      "id": "USR-002",
      "name": "Dr. Ramesh Mehta",
      "email": "dr.mehta@flowcare.hospital",
      "role": "DOCTOR",
      "departmentId": "DEP-GM",
      "departmentName": "General Medicine"
    }
  }
  ```

---

## 2. Reception & Registration Endpoints

### Register Patient & Initiate Visit
- **Endpoint:** `POST /reception/register/`
- **Request Body:**
  ```json
  {
    "fullName": "Ananya Sharma",
    "age": 28,
    "gender": "FEMALE",
    "contactNumber": "9876543210",
    "chiefComplaint": "Fever, chills and persistent cough",
    "priority": "NORMAL",
    "targetDepartmentId": "DEP-GM"
  }
  ```
- **Response (201 Created):**
  ```json
  {
    "patientId": "PT-1002",
    "visitId": "VIS-2026-0002",
    "token": "GM-025",
    "accessToken": "acc-token-uuid-456",
    "portalUrl": "/patient/visit/acc-token-uuid-456",
    "estimatedWaitMinutes": 15
  }
  ```

---

## 3. Patient Mobile Portal Endpoints

### Fetch Real-Time Patient Portal State
- **Endpoint:** `GET /patient/portal/:accessToken/`
- **Response (200 OK):**
  ```json
  {
    "patient": {
      "id": "PT-1001",
      "fullName": "Rahul Sharma",
      "age": 34,
      "gender": "MALE",
      "contactNumber": "+91 98765 43210"
    },
    "visit": {
      "id": "VIS-2026-0001",
      "token": "GM-024",
      "currentDepartment": "General Medicine",
      "currentDepartmentLocation": "Room 104, 1st Floor",
      "status": "IN_PROGRESS",
      "priority": "NORMAL",
      "registeredAt": "09:15 AM",
      "positionInQueue": 1,
      "patientsAhead": 0,
      "estimatedWaitMinutes": 5,
      "assignedDoctor": "Dr. Ramesh Mehta"
    },
    "journeyTimeline": [
      {
        "stageId": "STG-1",
        "departmentCode": "REG",
        "departmentName": "Reception & Triage",
        "status": "COMPLETED",
        "completedAt": "09:20 AM"
      },
      {
        "stageId": "STG-2",
        "departmentCode": "GM",
        "departmentName": "Doctor Consultation (Round 1)",
        "status": "IN_PROGRESS"
      }
    ],
    "notifications": [
      {
        "id": "NOTIF-01",
        "title": "Welcome to FlowCare",
        "message": "Your token GM-024 is registered.",
        "type": "INFO",
        "timestamp": "09:15 AM"
      }
    ]
  }
  ```

---

## 4. Clinical Department Queues

### Fetch Active Queue by Department
- **Endpoint:** `GET /queues/department/:departmentCode/`
  - Codes: `GM` (General Medicine), `LAB` (Laboratory), `PHARM` (Pharmacy)
- **Response (200 OK):** Array of `QueueEntry` objects:
  ```json
  [
    {
      "id": "Q-1001",
      "visitId": "VIS-2026-0001",
      "patientId": "PT-1001",
      "patientName": "Rahul Sharma",
      "patientAge": 34,
      "token": "GM-024",
      "status": "WAITING",
      "priority": "NORMAL",
      "position": 1,
      "patientsAhead": 0,
      "estimatedWaitMinutes": 5,
      "waitingDurationMinutes": 12,
      "consultationRound": 1
    }
  ]
  ```

---

## 5. Doctor Consultation Workflow

### Call Next Patient
- **Endpoint:** `POST /doctor/call-next/`
- **Request Body:** `{ "doctorId": "DOC-001" }`
- **Response (200 OK):** QueueEntry or null

### Start Consultation
- **Endpoint:** `POST /doctor/start-consultation/:visitId/`
- **Response (200 OK):** `{ "success": true, "status": "IN_CONSULTATION" }`

### Complete Consultation / Refer to Lab
- **Endpoint:** `POST /doctor/complete-consultation/`
- **Request Body:**
  ```json
  {
    "visitId": "VIS-2026-0001",
    "clinicalNotes": "Suspected dengue. CBC required.",
    "referralDepartmentId": "DEP-LAB",
    "requestedService": "Complete Blood Count (CBC)"
  }
  ```
- **Response (200 OK):** `{ "success": true, "nextToken": "LAB-031" }`

---

## 6. Diagnostic Laboratory Workflow

### Patient Check-in at Phlebotomy
- **Endpoint:** `POST /laboratory/check-in/`
- **Request Body:** `{ "visit_id": "VIS-2026-0001" }`

### Sample Collected
- **Endpoint:** `POST /laboratory/sample-collected/:visitId/`
- **Response (200 OK):** `{ "success": true, "status": "SAMPLE_COLLECTED" }`

### Lab Results Ready
- **Endpoint:** `POST /laboratory/results-ready/:visitId/`
- **Response (200 OK):** `{ "success": true, "status": "RESULTS_READY" }`

---

## 7. Central Pharmacy Workflow

### Dispense Medications & Complete Visit
- **Endpoint:** `POST /pharmacy/dispense/:visitId/`
- **Response (200 OK):** `{ "success": true, "visitCompleted": true }`

---

## 8. Administrative, Digital Twin & SimPy Simulation

### Executive Dashboard KPIs
- **Endpoint:** `GET /admin/dashboard/`
- **Response (200 OK):**
  ```json
  {
    "totalActiveVisits": 58,
    "totalWaitingPatients": 42,
    "avgObservedWaitMinutes": 28,
    "patientsServedToday": 184,
    "activeCounters": 8,
    "congestedDepartmentsCount": 2,
    "systemConnectionStatus": "CONNECTED",
    "lastRefreshedAt": "13:50:57"
  }
  ```

### Congestion Alerts
- **Endpoint:** `GET /admin/alerts/`
- **Response:** List of critical congestion alerts (e.g., Phlebotomy 30 patients waiting with 1 counter).

### Run SimPy Capacity Simulation
- **Endpoint:** `POST /simulation/run/`
- **Request Body:**
  ```json
  {
    "departmentCode": "LAB",
    "arrivalRatePerHour": 25,
    "serviceDurationMinutes": 10,
    "simulationHours": 4
  }
  ```
- **Response:** Comparative analysis of 1 counter, 2 counters, and 3 counters with average waiting times, clearance curves, and queue lengths.

### Approve Resource Recommendation
- **Endpoint:** `POST /recommendations/:recommendationId/approve/`
- **Response (200 OK):** Automatically updates `active_counters` on the Department model in the database!

# FlowCare — Comprehensive REST API Contract

**Base URL**: `/api/v1`  
**Authentication**: Bearer Token via Header `Authorization: Bearer <token>`  
**Content-Type**: `application/json`  

---

## 1. Authentication & Staff Session

### `POST /api/v1/auth/login/`
Authenticates staff members and returns role configuration.
- **Request Body**:
  ```json
  {
    "username": "mehta@flowcare.hospital",
    "password": "password123"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "token": "flowcare-django-drf-token-9883",
    "user": {
      "id": "USR-002",
      "name": "Dr. Ramesh Mehta",
      "email": "mehta@flowcare.hospital",
      "role": "DOCTOR",
      "departmentId": "DEP-GM",
      "departmentName": "General Medicine"
    }
  }
  ```

---

## 2. Patient Registration & Triage

### `POST /api/v1/visits/register/`
Registers a patient, issues a queue token, creates journey stages, and routes appropriately.
- **Request Body**:
  ```json
  {
    "fullName": "Suresh Kumar",
    "age": 45,
    "gender": "MALE",
    "contactPhone": "+91 98765 43210",
    "visitReason": "General Consultation",
    "departmentId": "DEP-GM",
    "assignedDoctorId": "DOC-001",
    "priority": "NORMAL",
    "preferredLanguage": "hi",
    "navigationAssistanceRequested": false
  }
  ```
- **Emergency Override**: When `isEmergency: true` or `priority: "EMERGENCY"`, automatically routes to `DEP-EMERG` (Trauma Bay 1) with token `EMERG-0XX` for immediate triage intake ahead of routine elective queues.
- **Response (201 Created)**:
  ```json
  {
    "patientId": "PT-3842",
    "visitId": "VIS-2026-7841",
    "accessToken": "acc-984321",
    "token": "GM-034",
    "doctorName": "Dr. Ramesh Mehta",
    "departmentName": "General Medicine",
    "departmentCode": "GM",
    "roomLocation": "Ground Floor, Room 103",
    "queuePosition": 3,
    "patientsAhead": 2,
    "estimatedWaitMinutes": 15,
    "status": "WAITING",
    "preferredLanguage": "hi",
    "printedToken": {
      "hospitalName": "FlowCare Multi-Specialty Hospital",
      "token": "GM-034",
      "portalUrl": "/patient/visit/acc-984321"
    }
  }
  ```

---

## 3. Patient Portal & Accessibility

### `GET /api/v1/patient/portal/{access_token}/`
Retrieves live patient journey stages, current queue position, assigned doctor, and notifications.
- **Response (200 OK)**:
  ```json
  {
    "patientName": "Suresh Kumar",
    "token": "GM-034",
    "currentDepartment": "General Medicine",
    "queuePosition": 2,
    "estimatedWaitMinutes": 10,
    "journeyStages": [
      { "stageName": "Hospital Registration & Triage", "status": "COMPLETED", "order": 1 },
      { "stageName": "Consultation Round 1 (Dr. Mehta)", "status": "WAITING", "order": 2 },
      { "stageName": "Diagnostic Laboratory", "status": "PENDING", "order": 3 }
    ],
    "notifications": []
  }
  ```

### `PATCH /api/v1/patient/preferences/{access_token}/`
Updates patient preferred language, audio settings, or accessibility requests.

---

## 4. Doctor Consultation Workstation

### `GET /api/v1/doctors/{doctor_id}/queue/`
Retrieves a doctor's active consultation, called patients, and waiting patients.

### `POST /api/v1/doctors/{doctor_id}/status/`
Updates duty status (`AVAILABLE`, `ON_BREAK`, `OFF_DUTY`).
- **Request Body**: `{ "dutyStatus": "ON_BREAK" }`
- **Response (200 OK)**: `{ "success": true, "dutyStatus": "ON_BREAK" }`

### `POST /api/v1/doctor/refer-specialist/`
Refers a patient from one doctor to a specialist.
- **Request Body**:
  ```json
  {
    "visitId": "VIS-2026-7841",
    "targetDoctorId": "DOC-002",
    "referralNotes": "Suspected angina, urgent cardiology consultation",
    "priority": "URGENT"
  }
  ```

### `POST /api/v1/doctor/consultations/{visit_id}/complete/`
Completes doctor consultation and refers patient to Laboratory or Pharmacy.

---

## 5. Public Waiting Room TV Display (Privacy Compliant)

### `GET /api/v1/display/queue/?department=ALL`
Provides live calling data for high-contrast public screens. Contains zero patient PII.
- **Response (200 OK)**:
  ```json
  {
    "nowServing": [
      {
        "id": "q-101",
        "token": "GM-024",
        "departmentName": "General Medicine",
        "departmentCode": "GM",
        "destination": "Room 103",
        "floor": "Ground Floor",
        "status": "CALLED",
        "callEventId": "CALL-A1B2C3D4",
        "calledAt": "14:22"
      }
    ],
    "upNext": [
      { "token": "GM-025", "position": 1, "estimatedWaitMinutes": 5 }
    ]
  }
  ```

### `GET /api/v1/display/announcements/`
Retrieves recent public audio chime announcements.

---

## 6. Appointments & Concurrency Protection

### `POST /api/v1/appointments/book/`
Books an appointment slot. Protected by atomic concurrency checks.
- **Request Body**:
  ```json
  {
    "patientName": "Sunil Verma",
    "patientPhone": "+91 98333 44556",
    "patientAge": 42,
    "patientGender": "MALE",
    "departmentId": "DEP-GM",
    "doctorId": "DOC-001",
    "appointmentDate": "2026-12-05",
    "timeSlot": "11:00 AM",
    "symptoms": "Follow-up consultation",
    "priority": "ROUTINE"
  }
  ```
- **Double-Booking Conflict (409 Conflict)**:
  ```json
  {
    "error": {
      "message": "Time slot 11:00 AM on 2026-12-05 is already reserved for Dr. Ramesh Mehta. Please select an alternate slot."
    }
  }
  ```

### `POST /api/v1/appointments/check-in/{booking_reference}/`
Converts booked appointment into active hospital visit and issues token.

---

## 7. Caregiver Access & Tracking

### `POST /api/v1/visits/{visit_id}/caregivers/`
Generates a secure caregiver pass token.
- **Request Body**:
  ```json
  {
    "caregiverName": "Ritu Sharma (Daughter)",
    "relationship": "Daughter",
    "caregiverPhone": "+91 98888 77777"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "accessToken": "care-a1b2c3d4e5f6",
    "caregiverPortalUrl": "/caregiver/portal/care-a1b2c3d4e5f6"
  }
  ```

### `GET /api/v1/caregiver/portal/{access_token}/`
Read-only visit tracker for family members.

---

## 8. Digital Twin, Capacity Simulation & Administration

### `POST /api/v1/simulations/run/`
Runs SimPy discrete-event queue clearance simulation.
- **Request Body**:
  ```json
  {
    "waitingPatients": 30,
    "serviceDurationMean": 10.0,
    "activeCounters": 1
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "active_counters": 1,
    "queue_clearance_minutes": 300,
    "avg_wait_time_minutes": 145,
    "max_wait_time_minutes": 290,
    "patients_served": 30,
    "remaining_queue": 0,
    "resource_utilization_percent": 93.8
  }
  ```

### `POST /api/v1/admin/recommendations/{rec_id}/approve/`
Approves an operational capacity recommendation (e.g. activating phlebotomy counters 2 and 3). Idempotent.

### `GET /api/v1/admin/audit-logs/`
Retrieves tamper-evident operational and clinical audit trail.

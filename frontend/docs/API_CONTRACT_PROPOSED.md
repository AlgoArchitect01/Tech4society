# FlowCare — Proposed API Contract (PROPOSED)

**Status:** PROPOSED — Pending approval by backend engineer (Subhranshu)  
**Version:** 1.0.0-draft  
**Base URL:** `/api/v1`  
**Protocol:** REST over HTTPS  
**Content-Type:** `application/json`

---

## 1. Authentication & Session

### 1.1 Staff Login
- **Endpoint:** `POST /api/v1/auth/login/`
- **Status:** PROPOSED
- **Access:** Public
- **Request Body:**
```json
{
  "username": "dr.mehta",
  "password": "Password123!"
}
```
- **Response Body (200 OK):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsIn...",
  "user": {
    "id": "USR-002",
    "name": "Dr. Ramesh Mehta",
    "email": "dr.mehta@flowcare.hospital",
    "role": "DOCTOR",
    "department_id": "DEP-GM",
    "department_name": "General Medicine"
  }
}
```
- **Errors:** 400 Bad Request, 401 Unauthorized (Invalid credentials).

### 1.2 Current User Profile
- **Endpoint:** `GET /api/v1/auth/me/`
- **Status:** PROPOSED
- **Header:** `Authorization: Bearer <token>`
- **Response Body (200 OK):**
```json
{
  "id": "USR-002",
  "name": "Dr. Ramesh Mehta",
  "email": "dr.mehta@flowcare.hospital",
  "role": "DOCTOR",
  "department_id": "DEP-GM",
  "department_name": "General Medicine"
}
```

---

## 2. Patients & Visits

### 2.1 Register Patient & Create OPD Visit
- **Endpoint:** `POST /api/v1/visits/register/`
- **Status:** PROPOSED
- **Roles:** `RECEPTIONIST`, `ADMINISTRATOR`
- **Request Body:**
```json
{
  "full_name": "Rahul Sharma",
  "age": 24,
  "gender": "MALE",
  "contact_phone": "+91 98765 43210",
  "visit_reason": "Acute high fever and fatigue",
  "visit_type": "OPD",
  "department_id": "DEP-GM",
  "assigned_doctor_id": "DOC-001"
}
```
- **Response Body (201 Created):**
```json
{
  "patient_id": "PT-1001",
  "visit_id": "VIS-2026-0001",
  "access_token": "ACC-TK-9a8f23",
  "token": "GM-024",
  "doctor_name": "Dr. Mehta",
  "department_name": "General Medicine",
  "room_location": "Ground Floor, Room 103",
  "queue_position": 5,
  "patients_ahead": 4,
  "estimated_wait_minutes": 20,
  "status": "WAITING"
}
```

### 2.2 Patient Visit Journey by Access Token (Mobile Portal)
- **Endpoint:** `GET /api/v1/patient/portal/{access_token}/`
- **Status:** PROPOSED
- **Access:** Patient Secure Token (No login credentials needed)
- **Response Body (200 OK):**
```json
{
  "visit_id": "VIS-2026-0001",
  "patient_id": "PT-1001",
  "patient_name": "Rahul Sharma",
  "token": "GM-024",
  "current_stage": {
    "stage_name": "General Medicine Consultation",
    "department_name": "General Medicine",
    "doctor_name": "Dr. Mehta",
    "location": "Ground Floor, Room 103",
    "patients_ahead": 4,
    "estimated_wait_minutes": 20,
    "status": "WAITING"
  },
  "next_destination": {
    "department_name": "Diagnostic Laboratory",
    "floor": "1st Floor",
    "counter_room": "Counter LAB-C01",
    "instructions": "Fast for 2 hours if blood glucose is requested."
  },
  "journey_timeline": [
    {
      "id": "JRN-01",
      "stage_name": "Registration & Triage",
      "status": "COMPLETED",
      "completed_at": "2026-11-28T09:15:00Z"
    },
    {
      "id": "JRN-02",
      "stage_name": "Consultation Round 1 (Dr. Mehta)",
      "status": "WAITING",
      "estimated_wait_minutes": 20
    },
    {
      "id": "JRN-03",
      "stage_name": "Diagnostic Laboratory",
      "status": "PENDING"
    },
    {
      "id": "JRN-04",
      "stage_name": "Pharmacy Dispensing",
      "status": "PENDING"
    }
  ],
  "notifications": [
    {
      "id": "NOTIF-01",
      "message": "Token GM-024 generated. Please wait outside Room 103.",
      "timestamp": "2026-11-28T09:15:00Z"
    }
  ]
}
```

---

## 3. Department Queues & Clinical Workflows

### 3.1 Department Queue List
- **Endpoint:** `GET /api/v1/departments/{department_id}/queue/`
- **Status:** PROPOSED
- **Query Params:** `status=WAITING|CALLED|IN_SERVICE`
- **Response Body (200 OK):**
```json
{
  "department_id": "DEP-GM",
  "department_name": "General Medicine",
  "total_waiting": 14,
  "queue": [
    {
      "id": "Q-001",
      "visit_id": "VIS-2026-0001",
      "patient_id": "PT-1001",
      "patient_name": "Rahul Sharma",
      "patient_age": 24,
      "token": "GM-024",
      "priority": "NORMAL",
      "position": 5,
      "patients_ahead": 4,
      "estimated_wait_minutes": 20,
      "waiting_duration_minutes": 15,
      "status": "WAITING",
      "arrived_at": "2026-11-28T09:15:00Z",
      "consultation_round": 1
    }
  ]
}
```

### 3.2 Call Patient to Counter / Room
- **Endpoint:** `POST /api/v1/queues/{queue_id}/call/`
- **Status:** PROPOSED
- **Roles:** `DOCTOR`, `LAB_STAFF`, `PHARMACY_STAFF`
- **Response Body (200 OK):**
```json
{
  "queue_id": "Q-001",
  "status": "CALLED",
  "called_at": "2026-11-28T09:30:00Z"
}
```

### 3.3 Start Service
- **Endpoint:** `POST /api/v1/queues/{queue_id}/start/`
- **Status:** PROPOSED
- **Response Body (200 OK):**
```json
{
  "queue_id": "Q-001",
  "status": "IN_SERVICE",
  "started_at": "2026-11-28T09:32:00Z"
}
```

### 3.4 Doctor Consultation Completion & Department Referral
- **Endpoint:** `POST /api/v1/doctor/consultations/{visit_id}/complete/`
- **Status:** PROPOSED
- **Roles:** `DOCTOR`
- **Request Body:**
```json
{
  "clinical_notes": "Suspected dengue or viral fever. Platelet count required.",
  "referral_department_id": "DEP-LAB",
  "requested_service": "Complete Blood Count & Dengue Serology",
  "requires_follow_up": true,
  "follow_up_doctor_id": "DOC-001"
}
```
- **Response Body (200 OK):**
```json
{
  "visit_id": "VIS-2026-0001",
  "consultation_round_completed": 1,
  "next_department_id": "DEP-LAB",
  "referral_token": "LAB-031",
  "follow_up_scheduled": true
}
```

### 3.5 Laboratory Check-In & Arrival Confirmation
- **Endpoint:** `POST /api/v1/laboratory/check-in/`
- **Status:** PROPOSED
- **Roles:** `LAB_STAFF`
- **Request Body:**
```json
{
  "visit_id": "VIS-2026-0001"
}
```
- **Response Body (200 OK):**
```json
{
  "queue_id": "QLAB-009",
  "token": "LAB-031",
  "patients_ahead": 12,
  "estimated_wait_minutes": 45,
  "status": "WAITING"
}
```

### 3.6 Diagnostic Status Updates
- **Sample Collected:** `POST /api/v1/diagnostics/{visit_id}/sample-collected/`
- **Results Ready:** `POST /api/v1/diagnostics/{visit_id}/results-ready/`
- **Status:** PROPOSED
- **Response Body (200 OK):**
```json
{
  "visit_id": "VIS-2026-0001",
  "diagnostic_status": "RESULTS_READY",
  "completed_at": "2026-11-28T10:45:00Z"
}
```

### 3.7 Pharmacy Dispensing & Complete Visit
- **Endpoint:** `POST /api/v1/pharmacy/dispense/{visit_id}/`
- **Status:** PROPOSED
- **Roles:** `PHARMACY_STAFF`
- **Request Body:**
```json
{
  "mark_visit_completed": true
}
```
- **Response Body (200 OK):**
```json
{
  "visit_id": "VIS-2026-0001",
  "status": "COMPLETED",
  "completed_at": "2026-11-28T11:15:00Z"
}
```

---

## 4. Administration, Digital Twin & What-If Simulation

### 4.1 Hospital Executive Overview
- **Endpoint:** `GET /api/v1/admin/dashboard/`
- **Status:** PROPOSED
- **Roles:** `ADMINISTRATOR`
- **Response Body (200 OK):**
```json
{
  "total_active_visits": 58,
  "total_waiting_patients": 42,
  "avg_observed_wait_minutes": 32,
  "patients_served_today": 184,
  "active_counters": 8,
  "congested_departments_count": 1,
  "system_connection_status": "CONNECTED",
  "last_refreshed_at": "2026-11-28T10:00:00Z"
}
```

### 4.2 Department Statuses & Congestion Alerts
- **Endpoint:** `GET /api/v1/admin/departments/`
- **Status:** PROPOSED
- **Response Body (200 OK):**
```json
[
  {
    "id": "DEP-REG",
    "name": "Reception & Triage",
    "floor": "Ground Floor",
    "location": "Main Entrance",
    "total_waiting": 5,
    "active_patients": 2,
    "active_counters": 2,
    "total_counters": 3,
    "estimated_wait_minutes": 8,
    "congestion_level": "NORMAL"
  },
  {
    "id": "DEP-GM",
    "name": "General Medicine Consultation",
    "floor": "Ground Floor",
    "location": "Rooms 101-105",
    "total_waiting": 14,
    "active_patients": 3,
    "active_counters": 3,
    "total_counters": 4,
    "estimated_wait_minutes": 25,
    "congestion_level": "BUSY"
  },
  {
    "id": "DEP-LAB",
    "name": "Diagnostic Laboratory",
    "floor": "1st Floor",
    "location": "Wing B",
    "total_waiting": 30,
    "active_patients": 1,
    "active_counters": 1,
    "total_counters": 3,
    "estimated_wait_minutes": 150,
    "congestion_level": "CRITICAL"
  },
  {
    "id": "DEP-PHARM",
    "name": "Pharmacy",
    "floor": "Ground Floor",
    "location": "Exit Lobby",
    "total_waiting": 3,
    "active_patients": 2,
    "active_counters": 2,
    "total_counters": 3,
    "estimated_wait_minutes": 6,
    "congestion_level": "NORMAL"
  }
]
```

### 4.3 Run What-If Capacity Simulation (SimPy Backend)
- **Endpoint:** `POST /api/v1/simulations/run/`
- **Status:** PROPOSED
- **Roles:** `ADMINISTRATOR`
- **Request Body:**
```json
{
  "department_id": "DEP-LAB",
  "waiting_patients": 30,
  "current_active_counters": 1,
  "proposed_active_counters": 3,
  "avg_service_duration_minutes": 10,
  "simulation_horizon_minutes": 360,
  "estimated_arrival_rate_per_hour": 12
}
```
- **Response Body (200 OK):**
```json
{
  "id": "SIM-2026-881",
  "department_id": "DEP-LAB",
  "department_name": "Diagnostic Laboratory",
  "executed_at": "2026-11-28T10:02:15Z",
  "baseline": {
    "scenario_name": "Baseline (1 Counter)",
    "active_counters": 1,
    "queue_clearance_minutes": 300,
    "avg_wait_time_minutes": 145,
    "max_wait_time_minutes": 290,
    "patients_served": 30,
    "remaining_queue": 0,
    "resource_utilization_percent": 98.2,
    "queue_over_time": [
      { "minute": 0, "queue_length": 30 },
      { "minute": 60, "queue_length": 24 },
      { "minute": 120, "queue_length": 18 },
      { "minute": 180, "queue_length": 12 },
      { "minute": 240, "queue_length": 6 },
      { "minute": 300, "queue_length": 0 }
    ]
  },
  "proposed_scenarios": [
    {
      "scenario_name": "Proposed (2 Counters)",
      "active_counters": 2,
      "queue_clearance_minutes": 150,
      "avg_wait_time_minutes": 70,
      "max_wait_time_minutes": 140,
      "patients_served": 30,
      "remaining_queue": 0,
      "resource_utilization_percent": 88.5,
      "queue_over_time": [
        { "minute": 0, "queue_length": 30 },
        { "minute": 30, "queue_length": 24 },
        { "minute": 60, "queue_length": 18 },
        { "minute": 90, "queue_length": 12 },
        { "minute": 120, "queue_length": 6 },
        { "minute": 150, "queue_length": 0 }
      ]
    },
    {
      "scenario_name": "Optimal (3 Counters)",
      "active_counters": 3,
      "queue_clearance_minutes": 100,
      "avg_wait_time_minutes": 45,
      "max_wait_time_minutes": 90,
      "patients_served": 30,
      "remaining_queue": 0,
      "resource_utilization_percent": 82.0,
      "queue_over_time": [
        { "minute": 0, "queue_length": 30 },
        { "minute": 20, "queue_length": 24 },
        { "minute": 40, "queue_length": 18 },
        { "minute": 60, "queue_length": 12 },
        { "minute": 80, "queue_length": 6 },
        { "minute": 100, "queue_length": 0 }
      ]
    }
  ],
  "recommended_counters": 3,
  "estimated_wait_reduction_percent": 66.7,
  "is_feasible_with_current_staff": true
}
```

### 4.4 Simulation-Backed Recommendations & Administrative Approval
- **List Recommendations:** `GET /api/v1/admin/recommendations/`
- **Approve Recommendation:** `POST /api/v1/admin/recommendations/{id}/approve/`
- **Reject Recommendation:** `POST /api/v1/admin/recommendations/{id}/reject/`
- **Status:** PROPOSED
- **Approve Response (200 OK):**
```json
{
  "recommendation_id": "REC-001",
  "department_id": "DEP-LAB",
  "status": "APPROVED",
  "active_counters_now": 3,
  "reallocated_staff_ids": ["STF-014", "STF-019"],
  "updated_estimated_wait_minutes": 45,
  "message": "Configuration applied successfully. Counters LAB-C02 and LAB-C03 activated."
}
```

---

## 5. Standard Error Envelopes

### Standard 4xx / 5xx Format
```json
{
  "error": {
    "code": "INVALID_STATE_TRANSITION",
    "message": "Cannot mark results ready before sample collection is completed.",
    "field_errors": {
      "status": "Sample not collected yet."
    }
  }
}
```

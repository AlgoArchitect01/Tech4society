# FlowCare — Database Schema Specification

**Engine:** SQLite 3 (Development / Single-Node Container) / Relational Model  
**ORM:** Django 6.1.3  
**Migration Count:** 3 Applied (`0001_initial`, `0002_patient_assigned_escort_name_and_more`, `0003_auditlog_doctor_duty_status_and_more`)  

---

## 1. Entity-Relationship Overview

```
 ┌────────────────┐          ┌────────────────┐
 │   Department   │1        *│     Doctor     │
 │────────────────│──────────│────────────────│
 │ id (PK)        │          │ id (PK)        │
 │ name           │          │ name           │
 │ code           │          │ department_id  │
 │ floor          │          │ specialization │
 │ total_counters │          │ duty_status    │
 └───────┬────────┘          └───────┬────────┘
         │1                          │1
         │                           │
         │*                          │*
 ┌───────┴────────┐          ┌───────┴────────┐
 │ ServiceCounter │          │ DoctorSchedule │
 └────────────────┘          └────────────────┘
         ▲
         │
 ┌───────┴────────┐1        *┌────────────────┐
 │    Patient     │──────────│     Visit      │
 │────────────────│          │────────────────│
 │ id (PK)        │          │ id (PK)        │
 │ full_name      │          │ patient_id     │
 │ age, gender    │          │ current_dept_id│
 │ preferred_lang │          │ assigned_doc_id│
 └────────────────┘          │ access_token   │
                             │ is_emergency   │
                             └───────┬────────┘
                                     │1
                   ┌─────────────────┼─────────────────┐
                  *│                *│                *│
          ┌────────┴───────┐ ┌───────┴────────┐ ┌──────┴─────────┐
          │  JourneyStage  │ │   QueueEntry   │ │ CaregiverAccess│
          └────────────────┘ └────────────────┘ └────────────────┘
```

---

## 2. Model Definitions

### `Department` (`hospital_department`)
Hospital operating units (OPD clinics, Diagnostics, Pharmacy, Emergency).
- `id` (CharField, PK, e.g. `DEP-GM`, `DEP-EMERG`)
- `name` (CharField, max 128)
- `code` (CharField, max 16, e.g. `GM`, `LAB`, `EMERG`)
- `floor` (CharField, max 64)
- `location` (CharField, max 128)
- `total_counters` (IntegerField, default 3)
- `active_counters` (IntegerField, default 1)
- `estimated_wait_minutes` (IntegerField, default 15)
- `congestion_level` (CharField, `NORMAL` | `BUSY` | `CRITICAL`)

### `Doctor` (`hospital_doctor`)
Specialist medical practitioners.
- `id` (CharField, PK, e.g. `DOC-001`)
- `name` (CharField, max 128)
- `department` (ForeignKey -> `Department`, CASCADE)
- `room_number` (CharField, max 64)
- `specialization` (CharField, max 128)
- `is_available` (BooleanField, default True)
- `duty_status` (CharField, `AVAILABLE` | `IN_CONSULTATION` | `ON_BREAK` | `OFF_DUTY` | `ON_LEAVE`)
- `shift_name` (CharField, max 64)
- `shift_start` / `shift_end` (CharField, max 16)
- `max_daily_patients` (IntegerField, default 35)
- `qualifications_summary` (CharField, max 256)
- `active_consultations_count` (IntegerField, default 0)

### `DoctorSchedule` (`hospital_doctorschedule`)
Weekly clinic duty schedules.
- `id` (CharField, PK, UUID)
- `doctor` (ForeignKey -> `Doctor`, CASCADE)
- `day_of_week` (CharField, e.g. `Monday`)
- `shift_name` (CharField, max 64)
- `shift_start` / `shift_end` (CharField, max 16)
- `room_number` (CharField, max 64)
- `is_active` (BooleanField, default True)

### `Patient` (`hospital_patient`)
Demographics and accessibility requirements.
- `id` (CharField, PK, e.g. `PT-1001`)
- `full_name` (CharField, max 128)
- `age` (IntegerField)
- `gender` (CharField, `MALE` | `FEMALE` | `OTHER`)
- `contact_phone` (CharField, max 32)
- `preferred_language` (CharField, `en` | `hi` | `pa` | `mr` | `or` | `te` | `bn`)
- `navigation_assistance_requested` (BooleanField, default False)
- `assistance_preference` (CharField, `NONE` | `WHEELCHAIR` | `VOLUNTEER` | `AUDIO_GUIDE`)
- `has_smartphone` (BooleanField, default True)
- `assistance_status` (CharField, `NONE` | `PENDING` | `ASSIGNED` | `COMPLETED`)
- `assigned_escort_name` (CharField, nullable)

### `Visit` (`hospital_visit`)
Encounters through the hospital system.
- `id` (CharField, PK, e.g. `VIS-2026-1001`)
- `patient` (ForeignKey -> `Patient`, CASCADE)
- `visit_reason` (CharField, max 256)
- `visit_type` (CharField, `OPD` | `EMERGENCY` | `LAB_FOLLOWUP`)
- `current_department` (ForeignKey -> `Department`)
- `assigned_doctor` (ForeignKey -> `Doctor`, nullable)
- `status` (CharField, `WAITING` | `IN_SERVICE` | `COMPLETED` | `CANCELLED`)
- `started_at` (DateTimeField, auto_now_add)
- `access_token` (CharField, unique, max 64)
- `is_emergency` (BooleanField, default False)
- `priority` (CharField, `NORMAL` | `URGENT` | `EMERGENCY` | `ELDERLY` | `WHEELCHAIR`)
- `referral_doctor_id` (CharField, nullable)
- `referral_notes` (TextField, nullable)

### `QueueEntry` (`hospital_queueentry`)
Department-level queue tickets.
- `id` (CharField, PK, UUID)
- `visit` (ForeignKey -> `Visit`, CASCADE)
- `patient` (ForeignKey -> `Patient`, CASCADE)
- `token` (CharField, max 16, e.g. `GM-024`, `EMERG-001`)
- `department` (ForeignKey -> `Department`, CASCADE)
- `assigned_doctor` (ForeignKey -> `Doctor`, nullable)
- `service_counter` (ForeignKey -> `ServiceCounter`, nullable)
- `status` (CharField, `WAITING` | `CALLED` | `IN_SERVICE` | `COMPLETED` | `REFERRED` | `NO_SHOW` | `DEFERRED`)
- `priority` (CharField, max 32)
- `position` (IntegerField)
- `patients_ahead` (IntegerField)
- `estimated_wait_minutes` (IntegerField)
- `arrived_at` / `called_at` (DateTimeField)
- `call_event_id` (CharField, nullable)
- `assigned_room_or_counter` (CharField, nullable)

### `Appointment` (`hospital_appointment`)
Pre-visit reservations with double-booking constraints.
- `id` (CharField, PK, UUID)
- `booking_reference` (CharField, unique, max 32, e.g. `APT-54812`)
- `patient_name` / `patient_phone` / `patient_age` / `patient_gender` / `preferred_language`
- `department` (ForeignKey -> `Department`)
- `doctor` (ForeignKey -> `Doctor`, nullable)
- `appointment_date` (DateField)
- `time_slot` (CharField, max 32)
- `symptoms` (TextField)
- `priority` (CharField, default `ROUTINE`)
- `status` (CharField, `BOOKED` | `CHECKED_IN` | `CANCELLED`)

### `Recommendation` (`hospital_recommendation`)
SimPy simulation-generated capacity reallocation proposals.
- `id` (CharField, PK, e.g. `REC-001`)
- `department` (ForeignKey -> `Department`)
- `congestion_reason` (CharField, max 256)
- `current_active_counters` (IntegerField)
- `recommended_active_counters` (IntegerField)
- `additional_staff_required` (IntegerField)
- `available_qualified_staff` (IntegerField)
- `equipment_ready` (BooleanField)
- `estimated_queue_reduction_percent` (FloatField)
- `status` (CharField, `PENDING` | `APPROVED` | `REJECTED`)

### `AuditLog` (`hospital_auditlog`)
Tamper-evident operational and clinical audit trail.
- `id` (CharField, PK, UUID)
- `event_type` (CharField, e.g. `EMERGENCY_PATHWAY_ACTIVATED`, `APPOINTMENT_BOOKED`, `SPECIALIST_REFERRAL`, `DUTY_STATUS_CHANGE`)
- `user_name` / `user_role` (CharField)
- `department_code` / `patient_id` / `token` (CharField)
- `details` (TextField)
- `timestamp` (DateTimeField, auto_now_add)

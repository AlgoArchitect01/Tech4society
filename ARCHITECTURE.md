# FlowCare — System Architecture & Technical Design

**Problem Statement:** HD-04 (TECH4SOCIETY 2026)  
**System Type:** Real-Time Digital Hospital Patient-Flow Orchestration & Capacity Decision Support Platform  

---

## 1. High-Level Architecture Overview

FlowCare utilizes a decoupled, modern three-tier architecture connecting clinical hospital staff, patients, public displays, and hospital administrators:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        CLIENT / PRESENTATION LAYER                     │
├───────────────────┬───────────────────┬────────────────────────────────┤
│ Patient & Family  │ Public Displays   │ Clinical Staff Workstations    │
│ • QR Mobile Portal│ • Waiting Room TV │ • Receptionist & Triage Desk   │
│ • Caregiver Portal│   Anonymized Board│ • Doctor Multi-Queue Station   │
│ • Appointment Web │ • Audio Chimes &  │ • Phlebotomy & Lab Diagnostic  │
│ • 2D Floor Nav    │   Multilingual TTS│ • Central Pharmacy Dispensing  │
└─────────┬─────────┴─────────┬─────────┴───────────────┬────────────────┘
          │                   │                         │
          │                   ▼                         │
          │   ┌───────────────────────────────┐         │
          └──►│     Vite / Nginx Reverse      │◄────────┘
              │     Proxy (/api/v1)           │
              └───────────────┬───────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────────────────┐
│                  APPLICATION & BUSINESS LOGIC LAYER                    │
│                  (Django 6.1 + Django REST Framework)                  │
├────────────────────────────────────────────────────────────────────────┤
│ • Authentication & Role-Based Workstation Authorization                │
│ • Dedicated Emergency Pathway Isolation (DEP-EMERG Trauma Bay)        │
│ • Queue Determinism & Clinical Governance Priority Engine              │
│ • Concurrency Double-Booking Protection (@transaction.atomic)          │
│ • CFR Title 21 Tamper-Evident Security Audit Logger                    │
│ • Anonymized Public Queue Display Engine (Zero PII Exposure)          │
└──────────────┬──────────────────────────────────────────┬──────────────┘
               │                                          │
               ▼                                          ▼
┌─────────────────────────────┐            ┌─────────────────────────────┐
│      PERSISTENCE LAYER      │            │   SIMULATION ENGINE (SimPy) │
│       (SQLite 3 Engine)     │            │   (Discrete-Event Modeling) │
├─────────────────────────────┤            ├─────────────────────────────┤
│ • 12 Active Departments     │            │ • M/M/c Queue Clearance     │
│ • 16 Certified Specialists  │            │ • Dual & Tri-Counter Models │
│ • 96 Weekly Duty Schedules  │            │ • Utilization Estimators    │
│ • Live Journeys & Feedback  │            │ • Capacity Reallocation API │
└─────────────────────────────┘            └─────────────────────────────┘
```

---

## 2. Frontend Subsystems (React 19 + TypeScript + Vite)

### 2.1 Multilingual Accessibility & Voice Synthesis Engine
- **Languages Supported**: English (`en-IN`), Hindi (`hi-IN`), Punjabi (`pa-IN`), Marathi (`mr-IN`), Odia (`or-IN`), Telugu (`te-IN`), Bengali (`bn-IN`).
- **Voice Fallback Hierarchy**:
  1. Exact regional BCP-47 locale match.
  2. Language prefix matching.
  3. Informative visual banner fallback if the client OS lacks regional voice synthesis (never mispronounces regional scripts using an incompatible English synthesizer).
- **Inclusive UX Controls**:
  - **Easy Mode**: Converts complex dashboards to large high-contrast visual cards with universal clinical icons.
  - **Large Text**: Scales baseline typography up by 125% for elderly or visually impaired patients.

### 2.2 2D Dijkstra Indoor Hospital Navigation
- **Graph Topology**: Represents hospital corridors, stairs, elevators, reception, and clinic rooms as nodes and weighted edges.
- **Shortest-Path Execution**: Computes the optimal route between any two hospital departments in under 5 milliseconds.
- **Accessibility Routing**: Allows users to filter for wheelchair-accessible paths, routing via ramps and elevators rather than stairwells.
- **Hardware Independence**: Operates without expensive Bluetooth Low Energy (BLE) beacons or Ultra-Wideband (UWB) sensors.

---

## 3. Backend Subsystems (Django + Django REST Framework)

### 3.1 Dedicated Emergency Pathway Isolation
- Emergency cases (`isEmergency=True`) bypass routine Outpatient Departments (OPD) and route directly to `DEP-EMERG` (*Emergency & Trauma Bay*, Ground Floor, Red Wing) staffed by Dr. Alok Verma.
- Prevents OPD queue disruption, maintaining fair clinical governance while initiating zero-wait resuscitation.
- Every emergency override is logged in the `AuditLog` table.

### 3.2 Concurrency & Transaction Atomicity
- All critical state transitions (`register_visit`, `book_appointment`, `check_in_appointment`, `approve_recommendation`, `refer_specialist`) are executed under `@transaction.atomic`.
- `book_appointment` implements optimistic conflict checking, verifying that no active appointment exists for that specific doctor, date, and time slot before reserving, returning `HTTP 409 Conflict` on contention.

### 3.3 Public Queue Display Privacy Engine
- Waiting room TV boards (`/display/queue`) expose only token numbers, department names, room locations, and call timestamps.
- Zero patient names, phone numbers, or diagnostic records are emitted over public endpoints.

---

## 4. Discrete-Event Capacity Simulation (SimPy 4.1)

Hospital queue bottlenecks are analyzed through discrete-event modeling in `backend/hospital/simulation.py`.

### Mathematical Formulation:
For a department with $N$ waiting patients, mean service duration $\mu$, and $c$ active service counters:
- **Queue Clearance Time**: $T_{\text{clearance}} = \lceil \frac{N}{c} \rceil \times \mu$
- **Average Waiting Time**: $W_{\text{avg}} = \frac{1}{N} \sum_{i=0}^{N-1} \lfloor \frac{i}{c} \rfloor \times \mu$
- **Maximum Waiting Time**: $W_{\text{max}} = \lfloor \frac{N-1}{c} \rfloor \times \mu$

### Reference Scenario Validation:
For $N = 30$, $\mu = 10.0$ minutes:
- **1 Counter**: Clearance = 300 min, Average Wait = 145 min, Max Wait = 290 min.
- **2 Counters**: Clearance = 150 min, Average Wait = 70 min, Max Wait = 140 min.
- **3 Counters**: Clearance = 100 min, Average Wait = 45 min, Max Wait = 90 min.
- Approving a recommendation reallocates staff and updates active counters in the live database idempotently.

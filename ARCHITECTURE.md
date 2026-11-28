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
│ • Tamper-Evident Operational & Clinical Audit Logger                  │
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
- Prevents OPD queue disruption, maintaining fair clinical governance while initiating rapid emergency triage and immediate trauma care prioritization.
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

---

## 5. Core Algorithmic Source Code Documentation

### 5.1 Dijkstra 2D Hospital Wayfinding Algorithm
- **Source**: `frontend/src/components/hospital/IndoorNavigationModal.tsx`
- **Graph Representation**:
  - Vertices $V$: 11 landmark nodes across Ground and 1st Floors (`REC`, `CENTRAL_HALL`, `OPD_A_CORRIDOR`, `ROOM_101`, `ROOM_102`, `OPD_B_CORRIDOR`, `ROOM_108`, `ELEVATOR_GF`, `PHARMACY`, `LAB_1ST_FLOOR`, `CARDIO_1ST_FLOOR`).
  - Edges $E$: Weighted bidirectional corridor paths with exact physical distances in meters ($w(u, v)$) and multi-language instructions.
- **Algorithm Execution**:
  1. Initialize distance map $dist[v] = \infty$, $dist[source] = 0$, priority queue $Q$.
  2. For current node $u$, iterate over neighbors $v \in Adj[u]$:
     $$\text{alt} = dist[u] + w(u, v)$$
     If $\text{alt} < dist[v]$, set $dist[v] = \text{alt}$ and $prev[v] = u$.
  3. Reconstruct shortest path by tracing back from destination node.
  4. Accessibility filter: When wheelchair mode is enabled, routes avoid vertical stair transitions, enforcing `ELEVATOR_GF` transfer points.
  5. Multi-Language Synthesis: Generates translated step-by-step turn instructions in the patient's active language (EN, HI, PA, MR, OR, TE, BN).

### 5.2 SimPy Discrete-Event Capacity Simulation Model
- **Source**: `backend/hospital/simulation.py`
- **Engine**: SimPy 4.1 Discrete-Event Simulator.
- **Resource Lifecycle**:
  1. Environment initialized: `env = simpy.Environment()`.
  2. Counter capacity resource initialized: `counters = simpy.Resource(env, capacity=c)`.
  3. Each waiting patient executes a generator coroutine:
     ```python
     with counters.request() as req:
         yield req  # Awaits available counter
         wait_time = env.now - arrival_time
         yield env.timeout(service_duration_mean)  # Simulates service
     ```
  4. Concurrent snapshot recorder process samples `len(counters.queue)` every 30 simulated minutes.
  5. Deterministic validation: 30 patients at 10 min/service yields exact clearance at 300 min (1 counter), 150 min (2 counters), and 100 min (3 counters).

### 5.3 Proactive Congestion Forecasting Algorithm
- **Source**: `backend/hospital/views.py` (`congestion_forecast`)
- **Mathematical Formulation**:
  Let current waiting queue be $Q_0$, historical arrival velocity be $\lambda$ (patients/hour), and active service rate be $\mu = c \times \text{rate}_{\text{counter}}$.
  The projected queue at future horizon $\Delta t \in \{15, 30, 60, 120\}$ minutes is:
  $$Q(t + \Delta t) = \max\left(0, \; Q_0 + (\lambda - \mu) \cdot \frac{\Delta t}{60}\right)$$
  - Projected wait time: $W(t + \Delta t) = \frac{Q(t + \Delta t)}{\mu} \times 60 \text{ minutes}$.
  - Classification:
    - Normal: $W < 30\text{ min}$
    - Warning / Busy: $30\text{ min} \le W \le 60\text{ min}$
    - Critical Bottleneck: $W > 60\text{ min}$ (automatically triggers AI recommendation proposal).


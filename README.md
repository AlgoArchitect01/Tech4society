# FlowCare — Digital Hospital Patient Flow & Operational Decision Support Platform

**Hackathon:** TECH4SOCIETY 2026  
**Problem Statement ID:** HD-04 — Digital Hospital Patient Flow and Waiting-Time Management System  
**Tagline:** Less Waiting. Better Coordination. Smarter Hospitals.  
**Theme:** Light Clinical Healthcare Theme (`#FFFFFF` clinical white, `#0077B6` medical blue, `#0D9488` healthcare teal, `#123047` navy headers).  
**Official Production Frontend:** [https://tech4society.vercel.app/](https://tech4society.vercel.app/)  
**Official Production Backend API:** [https://flowcare-backend-71z2.onrender.com](https://flowcare-backend-71z2.onrender.com)  
**Official Swagger API Docs:** [https://flowcare-backend-71z2.onrender.com/swagger/](https://flowcare-backend-71z2.onrender.com/swagger/)  
**Official Health Check:** [https://flowcare-backend-71z2.onrender.com/health/](https://flowcare-backend-71z2.onrender.com/health/)    
**Team:**  
- **Pratik** — Frontend Engineering, UI/UX Architecture & Accessibility  
- **Subhranshu** — Backend Architecture, Database Modeling & SimPy Simulation  

---

## 1. Executive Summary & Problem Context

Hospital Outpatient Departments (OPDs) in public and multi-specialty healthcare facilities experience severe queue bottlenecks, unpredictably long waiting times, and poor communication with non-English speaking, elderly, or digitally illiterate patients. When clinics operate as uncoordinated silos, phlebotomy or pharmacy counters become congested while other hospital resources sit underutilized.

**FlowCare** is a centralized, digital patient-flow orchestration platform built for TECH4SOCIETY 2026 to solve **Problem Statement HD-04**. It unifies:
1. **Dynamic Queue & Waiting-Time Estimation**: Real-time position tracking and queue clearance forecasting.
2. **Dedicated Emergency Clinical Governance**: Triage routing that sends emergency cases to a dedicated trauma bay (`DEP-EMERG`) without disrupting OPD queues.
3. **Inclusive 7-Language Accessibility**: Full translation and speech synthesis across 7 Indian regional languages (English, Hindi, Punjabi, Marathi, Odia, Telugu, Bengali) with Easy Mode and Large Text.
4. **Discrete-Event Simulation (SimPy 4.1)**: Mathematical capacity optimization predicting queue reduction and recommending actionable counter reallocations.
5. **2D Dijkstra Indoor Navigation**: Shortest-path topological wayfinding between hospital clinics and service counters.
6. **Privacy-Preserving TV Queue Display**: High-contrast waiting room monitor broadcasting token calls with **zero patient names or PII exposed**.

---

## 2. Platform Architecture

FlowCare operates on a decoupled client-server architecture with same-origin reverse proxying (`/api/v1` -> Django REST Framework):

```mermaid
flowchart LR
  subgraph Touchpoints["User Touchpoints & Workstations"]
    P["Patient Mobile Portal / Caregiver View"]
    TV["Anonymized Waiting Room TV Display"]
    S["Staff Workstations (Reception, Doctor, Lab, Pharmacy, Admin)"]
  end

  subgraph FE["Frontend SPA (React 19 + TypeScript + Vite)"]
    UI["7-Language Accessibility + 2D Dijkstra Nav + Digital Twin"]
    AuthCtx["AuthContext (Session Bearer Token)"]
  end

  subgraph BE["Backend API (Django 6.1 + DRF)"]
    RBAC["Session Auth (StaffSession) & require_roles RBAC"]
    Clinical["Triage, Consultation Lifecycle, STAT Lab & Pharmacy"]
    Sim["SimPy 4.1 Discrete-Event Engine"]
  end

  DB[("SQLite3 / PostgreSQL")]

  P --> UI
  TV --> UI
  S --> AuthCtx --> UI
  UI -->|"/api/v1 Reverse Proxy"| RBAC
  RBAC --> Clinical --> DB
  RBAC --> Sim
```

### Core Relational Data Model

```mermaid
erDiagram
  User ||--o| Doctor : authenticates
  User ||--o| Staff : authenticates
  User ||--o{ StaffSession : holds
  Department ||--o{ Doctor : hosts
  Department ||--o{ ServiceCounter : operates
  Patient ||--o{ Visit : starts
  Visit ||--o{ JourneyStage : tracks
  Visit ||--o{ QueueEntry : enters
  Visit ||--o{ DiagnosticReferral : requests
  Visit ||--o{ EmergencyTransfer : escalates
  Doctor ||--o{ Appointment : books
```

---

## 3. Core Modules & 10 Advanced Extensions

### Core Capabilities
1. **Patient Registration & Triage**: Barcode/token generation, preferred language capture, and triage priority.
2. **Dedicated Emergency Pathway**: True emergencies route to `DEP-EMERG` (Emergency & Trauma Bay, Ground Floor Red Wing) under Dr. Alok Verma with immediate trauma care protocols.
3. **Doctor Consultation Workstation**: Multi-queue management (`CALLED`, `IN_SERVICE`, `WAITING`), duty status toggle (`AVAILABLE`, `ON_BREAK`, `OFF_DUTY`), clinical notes, and diagnosis recording.
4. **Diagnostic Laboratory Workstation**: Sample collection logging, test progress tracking, and rapid result reporting.
5. **Central Pharmacy Dispensing**: Real-time prescription fulfillment queue and medication dispensing workflow.
6. **Command Center & Digital Twin**: Real-time departmental congestion meters, floor heatmaps, and counter monitoring.
7. **SimPy Capacity Simulation**: Discrete-event modeling evaluating baseline vs. proposed counter configurations with mathematically proven clearance curves.

### 10 Advanced Extensions
1. **Multi-Specialty Doctor Roster**: 16 certified doctors across all 8 specializations (Cardiology, Orthopedics, Pediatrics, Dermatology, ENT, Ophthalmology, OB/GYN, Emergency Medicine) with 96 weekly duty schedules.
2. **Cross-Department Specialist Referrals**: Seamless transfer of complex cases between doctors, creating sequenced journey stages and automated patient notifications.
3. **Smart Appointment Booking & Check-In**: Pre-visit appointment slot reservation with database conflict locks preventing double-booking, plus rapid 1-click reception check-in.
4. **Caregiver Remote Portal**: Dedicated read-only mobile view (`/caregiver/portal/:token`) allowing family members to monitor elderly or child journey progress without clinical write permissions.
5. **Patient Quality Feedback & Analytics**: 5-star rating and multidimensional service evaluation (Doctor, Wait Time, Cleanliness, Staff Courtesy) aggregated into executive analytics.
6. **Proactive Congestion Forecasting**: Predictive algorithm projecting queue bottlenecks at +15, +30, +60, and +120 minute horizons based on arrival velocities.
7. **Returning Patient Search & History**: Instant phone number or Patient ID lookup restoring clinical history and avoiding duplicate registrations.
8. **Public TV Display Privacy Engine**: High-contrast waiting room monitor (`/display/queue`) displaying token numbers and destinations with zero patient names or medical information exposed.
9. **Administrative Security Audit Logs**: Tamper-evident operational logging (`/admin/audit-logs`) capturing triage overrides, capacity reallocations, and specialist referrals.
10. **2D Dijkstra Indoor Hospital Navigation**: Interactive pathfinding modal calculating shortest corridors and wheelchair-accessible paths between any two hospital departments with multi-language voice announcements.

---

## 4. Technical Documentation Directory

| Document | Purpose |
| :--- | :--- |
| [ARCHITECTURE.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/ARCHITECTURE.md) | High-level system design, subsystems, SimPy mathematical model |
| [API_CONTRACT.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/API_CONTRACT.md) | REST API endpoints, request/response schemas, error handling |
| [DATABASE_SCHEMA.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/DATABASE_SCHEMA.md) | Relational database schema, Django models, field constraints |
| [TEST_REPORT.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/TEST_REPORT.md) | Automated testing report (69 passing unit, RBAC, concurrency, and E2E tests) |
| [FINAL_RELEASE_REPORT.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/FINAL_RELEASE_REPORT.md) | Release candidate sign-off, requirement traceability matrix, and benchmarks |
| [DEPLOYMENT_GUIDE.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/DEPLOYMENT_GUIDE.md) | Docker Compose, reverse proxy, and environment variable setup |
| [DEMO_SCRIPT.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/DEMO_SCRIPT.md) | Minute-by-minute evaluator walkthrough for hackathon judging |
| [KNOWN_LIMITATIONS.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/KNOWN_LIMITATIONS.md) | Transparent, defensible architectural boundaries & tradeoffs |
| [SECURITY.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/SECURITY.md) | Privacy-by-design principles, secret isolation, and anonymized queue displays |
| [CONTRIBUTING.md](file:///c:/Users/prati/OneDrive/Desktop/TECH4SOCIETY/CONTRIBUTING.md) | Development workflow, branching, and pull request checklist |

---

## 5. Technology Stack

- **Frontend**: React 19.2, TypeScript 5.8, Vite 8.4, Tailwind CSS 3.4, Recharts 3.7, Lucide Icons, Vitest 5.1
- **Backend**: Python 3.12, Django 6.1.3, Django REST Framework 3.18.3, SimPy 4.1.2, NumPy 2.2+, Pandas 2.2+
- **Database**: SQLite 3 (self-contained, zero external dependency setup; fully relational with 12 departments, 16 doctors, and foreign-key constraints)
- **Deployment**: Docker & Docker Compose 3.8, Nginx Alpine (multi-stage build with `/api/` reverse proxy)

---

## 6. Quick Start & Installation

### Prerequisites
- Node.js 20+ and npm
- Python 3.12+

### Step-by-Step Local Setup

#### 1. Setup Backend (Django)
```bash
cd backend

# Create and activate virtual environment
python -m venv venv
venv\Scripts\activate      # Windows (or: source venv/bin/activate on Linux/Mac)

# Install dependencies
pip install -r requirements.txt

# Run migrations
python manage.py migrate

# Seed synthetic demonstration data (idempotent)
python manage.py seed_demo

# Provision individual staff & doctor accounts with unique passwords (local output only)
python manage.py provision_staff_accounts --output local_credentials.json --reset-passwords

# (Optional) Create superuser for Django admin
python manage.py createsuperuser

# Start development server
python manage.py runserver 0.0.0.0:8000
```
Backend API will be accessible at `http://127.0.0.1:8000/api/v1/`.

#### 2. Setup Frontend (React + Vite)
```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev -- --host 0.0.0.0 --port 5173
```
Frontend application will be accessible at `http://localhost:5173/`.

### Running with Docker Compose
```bash
# Build and run both backend and frontend containers
docker-compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000/api/v1/`

---

## 7. Automated Testing Suite

FlowCare includes **69 automated tests** across the full stack:

### Frontend Unit & Accessibility Tests (40 Tests via Vitest)
```bash
cd frontend
npx vitest run --no-cache --run
```
*Output*: `4 passed (4 test files), 40 passed (40 tests) in 3.30s`

### Backend Django Integration, RBAC & Concurrency Tests (29 Tests)
```bash
cd backend
python manage.py test hospital.tests -v 2
```
*Output*: `Ran 29 tests in 26.383s. OK. (0 failures, 0 errors)`

### Production Build Verification
```bash
cd frontend
npm run build
```
*Output*: `tsc -b && vite build` completed cleanly in 2.22s with 0 TypeScript errors.

---

## 8. Security & Reproducibility Guarantee

- **Individual Credentials & Zero Hardcoded Secrets**: All staff and doctor accounts verify against Django's PBKDF2-SHA256 hashes with cryptographic `StaffSession` tokens and role enforcement. No hardcoded passwords or sensitive patient records exist in source files.
- **Excluded Databases**: Local SQLite database files (`db.sqlite3`) and provisioned credential handovers are excluded via `.gitignore`.
- **Reproducible Data Seeding**: Running `python manage.py migrate`, `python manage.py seed_demo`, and `python manage.py provision_staff_accounts` initializes a complete local environment with 12 departments, 16 doctors, 96 duty schedules, and 26 individual employee accounts.

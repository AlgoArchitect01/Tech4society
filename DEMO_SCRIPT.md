# FlowCare — 5-Minute Evaluator & Judge Demo Script

**Project:** FlowCare  
**Problem Statement:** HD-04 — Digital Hospital Patient Flow & Waiting-Time Management System  
**Objective:** Guide hackathon judges step-by-step through every core workflow and advanced extension feature in 5 to 7 minutes.

---

## Demo Preparation
1. Ensure Django backend is running at `http://127.0.0.1:8000`.
2. Ensure Vite frontend is running at `http://localhost:5173`.
3. Open `http://localhost:5173` in a Chrome or Edge browser.

---

## Act 1: The Patient Experience & Accessibility (2 Minutes)

### Step 1: Simplified Entry & Multilingual Voice Navigation
- **Action**: Go to landing page `http://localhost:5173`.
- **Narration**: *"FlowCare eliminates login barriers for patients. Ordinary patients don't need usernames or passwords. Notice our 7-language selector in the header."*
- **Click**: Click the language dropdown and select **हिन्दी (Hindi)**. Click the speaker icon to preview voice synthesis.
- **Click**: Toggle **Easy Mode** and **Large Text**. Notice high-contrast icons and scaled clinical typography designed for elderly and low-literacy patients.

### Step 2: Patient Registration & Dedicated Emergency Triage
- **Action**: Click **"Receptionist & Triage Station"** (or `/reception`).
- **Demo Routine Case**:
  - Fill Patient Name: `Ramesh Chandra`, Age: `52`, Department: `General Medicine`.
  - Click **"Register & Print Token"**.
  - Token `GM-0XX` is issued with estimated wait time.
- **Demo Emergency Protocol**:
  - Click **"Emergency Triage Case"** checkbox.
  - Notice the priority switches to `EMERGENCY`.
  - Click **"Register & Print Token"**.
  - *Show the result*: Token `EMERG-0XX` is issued and routed directly to **Emergency & Trauma Bay (Ground Floor, Red Wing)**. Routine General Medicine OPD queues are preserved without unfair queue disruptions.

### Step 3: Mobile Patient Portal & 2D Indoor Navigation
- **Action**: Open the patient portal link generated on the token (e.g. `/patient/visit/acc-...`).
- **Show**: Live 3-stage journey tracker, estimated wait time, and doctor room number.
- **Click**: Click **"Hospital Indoor Navigation"**.
- **Show**: Interactive 2D Dijkstra shortest-path floor map from Reception to the assigned consultation room with voice instructions in Hindi/English.
- **Click**: Click **"Family / Caregiver Access Pass"**. Enter caregiver name `Sunita (Daughter)`. Show the generated shareable link `/caregiver/portal/care-...` providing real-time tracking for relatives.

---

## Act 2: Clinical Workstations & Specialist Referrals (2 Minutes)

### Step 4: Doctor Workstation & Duty Status
- **Action**: Navigate to `/doctor`. Select **Dr. Ramesh Mehta** (Internal Medicine).
- **Show**: Active patient in Room 103, called patients, and waiting queue.
- **Action**: Click the **Duty Status** badge and switch to **"On Short Break (15m)"**. Notice how the system updates live.
- **Action**: Call next patient. Enter diagnosis: `Acute Angina with ST elevation`.
- **Action**: Click **"Refer to Specialist"**. Select **Dr. Ananya Iyer** (Cardiology OPD). Click **"Submit Referral"**.
- **Show**: The patient's journey dynamically updates with a new Cardiology consultation stage, preserving clinical continuity.

### Step 5: Laboratory & Pharmacy Fulfillment
- **Action**: Navigate to `/laboratory`. Check in the patient, mark sample collected, and release diagnostic results.
- **Action**: Navigate to `/pharmacy`. Dispense prescribed medications with 1-click verification.

---

## Act 3: Command Center, Digital Twin & What-If Simulation (2 Minutes)

### Step 6: Hospital Digital Twin
- **Action**: Navigate to `/admin` or `/admin/digital-twin`.
- **Show**: Hospital-wide operational command center with real-time congestion heatmaps across all 12 departments, active counter statuses, and bottleneck warnings.
- **Show**: **Proactive Congestion Forecasting** displaying predicted queue surges at +15, +30, +60, and +120 minutes.

### Step 7: SimPy Capacity Optimization & What-If Simulation
- **Action**: Navigate to `/admin/simulations` or click **"SimPy Simulation"**.
- **Scenario**: Laboratory phlebotomy queue bottleneck (30 waiting patients).
- **Show**:
  - Baseline (1 Counter): **300 minutes clearance**, average wait 145 min.
  - AI Recommendation: Activate 2 additional phlebotomy counters.
  - Simulated Outcome: **100 minutes clearance** (66.7% wait reduction).
- **Action**: Click **"Approve & Deploy Recommendation"**.
- **Show**: Instant atomic capacity adjustment activating Counters LAB-C02 and LAB-C03 in the live database.

### Step 8: Public TV Queue Display Privacy
- **Action**: Navigate to `/display/queue`.
- **Show**: High-contrast waiting room monitor displaying tokens, room destinations, and audio chime calls.
- **Highlight**: **Zero patient names or phone numbers are displayed**, ensuring 100% patient privacy compliance.

---

## Conclusion & Evaluation Questions
- *Summary*: FlowCare delivers a verified, production-ready solution that combines mathematical rigor (SimPy), clinical governance (trauma isolation), and universal human accessibility (7 languages + voice).

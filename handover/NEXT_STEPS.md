# FlowCare — Prioritized Next Steps & Continuation Tasks

This task list is designed for the incoming developer or Antigravity agent to immediately resume high-impact polish and demo preparation.

---

## Priority 1: Live Demo Rehearsal (Immediate)
- **Goal:** Execute a flawless end-to-end journey demonstration for judges.
- **Steps:**
  1. Open `http://localhost:5173/login`.
  2. Click **Receptionist** demo login -> Register a new patient -> Show generated QR code and live portal link.
  3. Open the portal URL in an incognito window or mobile viewport -> Show Token GM-025 and 15 min wait time.
  4. Use the header role switcher in staff layout to switch to **Doctor (Internal Medicine)** -> Call patient -> Complete consultation with Referral to **Diagnostic Lab**.
  5. Switch role to **Laboratory Technician** -> Show the patient appearing in the lab queue -> Click *Sample Collected* -> Click *Results Ready*.
  6. Switch role to **Pharmacist** -> Show patient at pharmacy -> Dispense medicines -> Click *Print Discharge Sheet*.
  7. Switch role to **Administrator** -> Navigate to `/admin/digital-twin` (inspect 2D node map) -> Navigate to `/admin/simulation` -> Run SimPy discrete-event simulation -> Approve recommendation REC-001 -> Show wait time plummet from 150 min to 45 min.

---

## Priority 2: UI Polish & Print Stylesheet
- **Task:** Add print-specific CSS rules to `frontend/src/index.css`:
  ```css
  @media print {
    body * {
      visibility: hidden;
    }
    #discharge-summary-print-area, #discharge-summary-print-area * {
      visibility: visible;
    }
    #discharge-summary-print-area {
      position: absolute;
      left: 0;
      top: 0;
      width: 100%;
    }
  }
  ```
- **Acceptance Criteria:** Printing the discharge summary directly outputs the clinical slip without surrounding layout headers or navigation.

---

## Priority 3: Optional JWT SimpleJWT Hardening (Backend)
- **Task:** Replace mock DRF tokens with cryptographically signed JSON Web Tokens (`djangorestframework-simplejwt`).
- **Prerequisites:** `pip install djangorestframework-simplejwt`.
- **Note:** Only proceed if strict backend endpoint authorization is required by hackathon judges. Current `AllowAny` + frontend `ProtectedRoute` is completely functional and demo-ready.

---

## Priority 4: Git Repository Initialization & Remote Push
- **Task:** Initialize git repository, commit all files, and connect to team GitHub remote.
- **Commands:**
  ```bash
  git init
  git add .
  git commit -m "feat(flowcare): complete full-stack clinical hospital flow platform"
  git remote add origin <team-repo-url>
  git push -u origin main
  ```

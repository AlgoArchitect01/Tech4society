# FlowCare — Agent Continuation Briefing

> **To the Incoming Antigravity Agent:**  
> Read this document first. You are resuming development on **FlowCare**, a full-stack digital hospital patient-flow and capacity optimization platform for the TECH4SOCIETY 2026 Hackathon (Problem Statement HD-04).

---

## 1. Project Identity & Mandates
- **Project Root:** `c:\Users\prati\OneDrive\Desktop\TECH4SOCIETY`
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS (`frontend/`)
- **Backend:** Django 6.1 + Django REST Framework + SimPy (`backend/`)
- **Database:** SQLite (`backend/db.sqlite3`) seeded with 31 patients, 4 departments, 5 counters, 3 staff
- **Design Standard:** Mandatory Light Healthcare Theme (Clinical White `#FFFFFF`, Ice Blue `#F0F7FC`, Medical Blue `#0077B6`, Healthcare Teal `#0D9488`, Deep Navy `#123047`). **No dark mode.**

---

## 2. Current Verified System State
- Both servers are actively running in background daemon tasks:
  - Django REST API: `http://127.0.0.1:8000/api/v1/`
  - Vite Frontend Dev Server: `http://localhost:5173/`
- Frontend build status: `npm run build` exits 0 (zero errors).
- Unit tests: `npx vitest run --no-cache` passes 8/8 tests.
- Backend check: `python manage.py check` passes with 0 issues.
- Authentication:
  - Frontend `AuthContext` and `ProtectedRoute` protect `/reception`, `/doctor`, `/laboratory`, `/pharmacy`, and `/admin/*`.
  - Quick-switch demo accounts available on `/login` and via the header dropdown in `StaffLayout.tsx`.

---

## 3. Key Files Reference
- `frontend/src/App.tsx` — Routing table and ProtectedRoute guards.
- `frontend/src/context/AuthContext.tsx` — Session state & role switcher.
- `frontend/src/components/common/ProtectedRoute.tsx` — Role verification.
- `frontend/src/api/contracts.ts` — TypeScript API contracts and schemas.
- `frontend/src/api/adapters/realAdapter.ts` — Axios live backend integration adapter.
- `backend/hospital/models.py` — 10 clinical data models.
- `backend/hospital/views.py` — REST endpoints for the complete clinical lifecycle.
- `backend/hospital/simulation.py` — SimPy discrete-event simulation engine.
- `backend/seed.py` — Initial synthetic data seeder.

---

## 4. Preservation Rules
- **DO NOT** delete `backend/db.sqlite3` or reset migrations.
- **DO NOT** rewrite working frontend pages or components.
- **ALWAYS** run vitest with `--no-cache` to avoid Windows OneDrive file locks.
- **MAINTAIN** the light clinical color palette in all future components.

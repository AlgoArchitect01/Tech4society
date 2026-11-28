# FlowCare — Backend Integration Guide

## 1. Quick Integration Checklist for Subhranshu (Backend Lead)
When the Django backend is ready for integration:

1. **Verify Backend Base URL**:
   Set `VITE_API_BASE_URL=http://localhost:8000/api/v1` in `frontend/.env`.

2. **Disable Mock Mode**:
   Set `VITE_USE_MOCK_API=false` in `frontend/.env`.

3. **CORS Headers in Django (`django-cors-headers`)**:
   Ensure `http://localhost:5173` (Vite dev server) is added to `CORS_ALLOWED_ORIGINS`.
   Allow methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`.
   Allow headers: `Content-Type`, `Authorization`.

4. **Verify Endpoint Schemas**:
   Check against `frontend/docs/API_CONTRACT_PROPOSED.md`.

## 2. Authentication Contract
- Frontend sends: `Authorization: Bearer <jwt_or_auth_token>`
- Login response must supply:
  ```json
  {
    "token": "string",
    "user": {
      "id": "string",
      "name": "string",
      "email": "string",
      "role": "RECEPTIONIST" | "DOCTOR" | "LAB_STAFF" | "PHARMACY_STAFF" | "ADMINISTRATOR"
    }
  }
  ```

## 3. Discrete-Event Simulation Engine Integration
- Simulation endpoint `POST /api/v1/simulations/run/` accepts:
  - `department_id`
  - `waiting_patients`
  - `current_active_counters`
  - `proposed_active_counters`
  - `avg_service_duration_minutes`
  - `simulation_horizon_minutes`
- Returns scenario comparisons (clearance time, average wait, max wait, and queue length over time points).

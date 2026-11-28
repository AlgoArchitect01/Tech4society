# FlowCare — Project Handover & Architecture Document

## 1. Executive Summary
- **Project Name:** FlowCare
- **Hackathon:** TECH4SOCIETY 2026
- **Problem Statement:** HD-04 (Digital Hospital Patient Flow & Operational Decision Support)
- **Primary Objective:** Deliver a centralized real-time hospital patient flow management, dynamic waiting-time estimation, bottleneck congestion detection, and discrete-event simulation-backed resource optimization platform.
- **Repository Root:** `c:\Users\prati\OneDrive\Desktop\TECH4SOCIETY`
- **Team Allocation:** 
  - **Lucky:** Frontend Architecture, Clinical UI/UX, Component Systems, State Management
  - **Subhranshu:** Backend Architecture, Django REST APIs, SimPy Engine, Database Schema

---

## 2. High-Level Architecture

FlowCare is built as a decoupled, dual-tier application designed for high clinical throughput and fault tolerance:

```
[Mobile Patient / Smartphone]     [Clinical Staff Workstations / Hospital Desktops]
          │                                              │
          ▼                                              ▼
   Patient Portal                                 Staff Terminals
   (/patient/visit/:token)              (/reception, /doctor, /lab, /pharm, /admin)
          │                                              │
          └──────────────────────┬───────────────────────┘
                                 │ HTTP / JSON
                                 ▼
                     ┌───────────────────────┐
                     │   Vite + React 19 SPA │
                     │  Tailwind CSS v4 + TS │
                     └───────────┬───────────┘
                                 │ Axios (Bearer Token)
                                 ▼
                     ┌───────────────────────┐
                     │ Django 6.1 + DRF Core │
                     │   Port 8000 (REST)    │
                     └─────┬───────────┬─────┘
                           │           │
            ┌──────────────┘           └──────────────┐
            ▼                                         ▼
   ┌─────────────────┐                      ┌────────────────────┐
   │ SQLite / Postgres│                     │ SimPy Simulation   │
   │ Relational Store│                      │ Capacity Engine    │
   └─────────────────┘                      └────────────────────┘
```

---

## 3. Technology Stack & Runtime Standards

| Tier | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React | 19.2.0 | Reactive component rendering |
| **Language** | TypeScript | ~5.9.3 | Type safety and contract enforcement |
| **Build Tool** | Vite | 8.4.0 (Rolldown) | Lightning-fast development & chunk splitting |
| **Styling** | Tailwind CSS | 4.1.18 | Custom clinical healthcare design tokens |
| **State & Data Fetching** | TanStack React Query | 5.90.21 | Server state caching & synchronization |
| **Icons & Visuals** | Lucide React | 0.575.0 | Medical and clinical workflow icons |
| **Charts** | Recharts | 3.7.0 | Wait-time distributions & hourly throughput |
| **Workflow Diagram** | @xyflow/react | 12.15.2 | Digital Twin 2D hospital topology |
| **Form Validation** | React Hook Form + Zod | 7.71.1 / 4.3.6 | Reception patient onboarding validation |
| **Backend Framework** | Django | 6.1.3 | Enterprise REST framework |
| **API Framework** | Django REST Framework | 3.16.1 | Serializers, API views, permissions |
| **CORS** | django-cors-headers | 4.9.0 | Cross-Origin resource sharing |
| **Simulation Engine** | SimPy | 4.1.1 | Discrete-event capacity simulation |
| **Database** | SQLite (Dev) / Postgres (Prod) | 3.x / 16+ | ACID relational store |

---

## 4. Clinical Design Language & Theme

FlowCare implements a **strict light healthcare theme** adhering to hospital contrast standards (WCAG AA):
- **Clinical White (`#FFFFFF`):** Base canvas and clinical record backgrounds
- **Ice Blue (`#F0F7FC`):** Soft backdrop reducing physician ocular fatigue
- **Medical Blue (`#0077B6` / `#0284C7`):** Primary action buttons, verified badges
- **Healthcare Teal (`#0D9488`):** Positive status, completion stages, vital signs
- **Deep Navy (`#123047` / `#0F172A`):** Clinical typography, high-contrast text
- **Warning Amber (`#F59E0B`):** Impending congestion, medium waiting delays
- **Critical Red (`#EF4444`):** Severe department bottlenecks, emergency triage

---

## 5. Current Development Status Summary
- **Frontend:** 100% Implemented (14 pages, layouts, responsive design, dual API adapters).
- **Backend:** 100% Implemented (18 REST endpoints, models, seed data, SimPy engine).
- **Authentication:** Dual-layer implemented. Role-based access control with `ProtectedRoute` on all clinical routes (`/reception`, `/doctor`, `/laboratory`, `/pharmacy`, `/admin/*`). Interactive demo role switcher enabled.
- **Verification:** Frontend production build passed, Vitest 8/8 tests passed, Django system check passed with 0 issues.

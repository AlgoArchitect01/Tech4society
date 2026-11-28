# FlowCare — Frontend Architecture & Technical Design

## 1. Executive Summary
FlowCare is a digital hospital patient-flow and operational decision-support platform (Problem Statement HD-04, TECH4SOCIETY 2026). It bridges the disconnect between waiting patients and operational staff through real-time queue tracking, dynamic wait-time estimation, departmental congestion detection, and a discrete-event simulation engine that models counter reallocations.

## 2. Layered Architecture
```
┌─────────────────────────────────────────────────────────────┐
│                       React Presentation                    │
│   (Staff Workstations, Mobile Patient Portal, Digital Twin) │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│                  Feature Hooks & State                      │
│        (TanStack Query: Caching, Polling, Invalidation)     │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│                    Typed Service Layer                      │
│               (FlowCareApiService Contracts)                │
└──────────────┬───────────────────────────────┬──────────────┘
               │                               │
┌──────────────▼──────────────┐ ┌──────────────▼──────────────┐
│       Mock API Adapter      │ │       Real API Adapter      │
│  (VITE_USE_MOCK_API=true)   │ │  (VITE_USE_MOCK_API=false)  │
│  Deterministic SimPy Flow   │ │    Django REST + PostgreSQL │
└─────────────────────────────┘ └─────────────────────────────┘
```

## 3. Strict Boundary Rules
- **Lucky (Frontend)** owns UI/UX, React components, state management, client data visualization, and the integration adapter.
- **Subhranshu (Backend)** owns Django models, PostgreSQL database, queue numbering algorithms, waiting-time mathematical models, SimPy simulation calculations, and authentication tokens.
- Persistent patient and operational state is never stored in `localStorage` as a makeshift database.
- Real API adapter strictly communicates with Django REST Framework endpoints. It fails fast when disconnected instead of silently reverting to mock data.

## 4. Design System Tokens (Light Healthcare Theme)
- Clinical White (`#FFFFFF`): Main surface cards, tables, forms
- Ice Blue Background (`#F0F7FC`): Clinical viewport canvas
- Medical Blue (`#0077B6`): Key interactive targets, active navigation
- Healthcare Teal (`#0D9488`): Secondary indicators, positive operational badges
- Deep Navy Text (`#123047`): Primary clinical typography
- Secondary Text (`#64748B`): Timestamps, metadata
- Normal Status (`#16A34A`): Normal load, completed service
- Warning Status (`#D97706`): Approaching threshold, pending lab results
- Critical Status (`#DC2626`): Departmental congestion, bottleneck alerts

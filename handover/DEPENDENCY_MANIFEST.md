# FlowCare — Dependency & Runtime Manifest

## 1. System Runtime Requirements
- **Node.js:** v20.18.0+ or v22.0.0+
- **npm:** v10.0.0+
- **Python:** v3.12.0+ (Tested on Python 3.12.8 Windows)
- **OS:** Windows / Linux / macOS

---

## 2. Frontend Dependencies (`frontend/package.json`)

### Core Libraries
- `react`: `^19.0.0`
- `react-dom`: `^19.0.0`
- `react-router-dom`: `^7.1.5`
- `@tanstack/react-query`: `^5.66.0`
- `axios`: `^1.7.9`

### UI & Styling
- `tailwindcss`: `^4.0.6`
- `@tailwindcss/vite`: `^4.0.6`
- `lucide-react`: `^0.475.0`
- `clsx`: `^2.1.1`
- `tailwind-merge`: `^3.0.1`

### Visualization & Charts
- `recharts`: `^2.15.1`
- `@xyflow/react`: `^12.4.2`
- `qrcode.react`: `^4.2.0`

### Forms & Validation
- `react-hook-form`: `^7.54.2`
- `zod`: `^3.24.1`
- `@hookform/resolvers`: `^3.10.0`

### Dev & Testing Dependencies
- `vite`: `^6.1.0` (Upgraded in environment to `8.4.0`)
- `typescript`: `~5.7.2`
- `vitest`: `^3.0.5`
- `@testing-library/react`: `^16.2.0`
- `@testing-library/jest-dom`: `^6.6.3`
- `jsdom`: `^26.0.0`

---

## 3. Backend Dependencies (`backend/requirements.txt`)

```text
django>=5.1.0,<6.2.0
djangorestframework>=3.15.0
django-cors-headers>=4.4.0
simpy>=4.1.0
```

---

## 4. Docker Container Configuration
- `frontend/Dockerfile`: Multi-stage build (`node:20-alpine` -> `nginx:alpine`).
- `backend/Dockerfile`: `python:3.12-slim` with auto-migration and seed script execution.
- `docker-compose.yml`: Binds frontend to `5173:80` and backend to `8000:8000`.

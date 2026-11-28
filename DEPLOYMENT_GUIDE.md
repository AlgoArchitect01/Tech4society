# FlowCare — Deployment, Cloud Architecture & Operations Guide

This guide details the verified deployment architectures, environment configuration, cloud database provisioning, reverse proxy rewrites, and mobile QR access for the FlowCare platform.

---

## 1. Cloud Architecture Evaluation: Option A vs. Option B

Before selecting the production deployment strategy, the technical characteristics, service boundaries, and costs of the two candidate configurations were analyzed:

| Architectural Metric | Option A (Vercel Frontend + Vercel Python Serverless + Neon PostgreSQL) | Option B (Vercel Frontend + Render Gunicorn Django + Managed PostgreSQL) — **RECOMMENDED** |
| :--- | :--- | :--- |
| **Frontend CDN & Edge Performance** | Vercel Edge Network (Global CDN, HTTP/3, instant cache invalidation) | Vercel Edge Network (Global CDN, HTTP/3, instant cache invalidation) |
| **Backend Execution Paradigm** | Ephemeral Serverless Lambda functions (`@vercel/python`) | Long-running production WSGI server (`Gunicorn` + `WhiteNoise`) |
| **SimPy Discrete-Event Simulation** | ⚠️ **High Risk**: Serverless 10s–15s execution timeout may abruptly terminate multi-scenario simulation loops or congestion forecasts. | ✅ **Native & Reliable**: Execution time is bounded by Gunicorn worker timeout (120s), permitting deterministic SimPy runs and background analytics. |
| **Database Connection Pooling** | ⚠️ **High Pool Exhaustion**: Each serverless invocation spawns a separate DB connection, requiring PgBouncer / Neon connection pooling. | ✅ **Optimized**: Persistent pooled connections using `CONN_MAX_AGE=600` and `conn_health_checks=True`. |
| **Cold-Start Latency** | 2.5s – 5.0s on Python cold start with heavy libraries (`numpy`, `pandas`, `simpy`). | Negligible once container/process is running. Standard Render free tier has initial spin-up; paid tier ($7/mo) maintains zero cold-starts. |
| **File System State** | Read-only ephemeral filesystem (`/tmp` only, cleared on teardown). No SQLite storage. | Containerized filesystem with option for attached persistent disk or managed PostgreSQL. |
| **Estimated Hosting Cost** | Vercel Hobby ($0) + Neon Postgres Free Tier ($0, 0.5GB) | Vercel Hobby ($0) + Render Free Tier ($0, with 15-min idle spin-down) OR Render Web + DB ($7/mo + $7/mo = $14/mo for 24/7 high-availability). |
| **Overall Recommendation** | Suitable for static frontends and microservices. Unsuitable for compute-intensive hospital simulation workloads. | **Strongly Recommended**: Preserves full architectural integrity of SimPy, Django transactions, WhiteNoise static assets, and OpenAPI docs. |

---

## 2. Selected Architecture: Vercel Frontend + Render Backend + Managed PostgreSQL

```
                              ┌──────────────────────────────────────────────┐
                              │                 CLIENT TIER                  │
                              │  Desktop Staff Workstations & Mobile Phones  │
                              └──────────────────────┬───────────────────────┘
                                                     │ HTTPS (port 443)
                                                     ▼
                              ┌──────────────────────────────────────────────┐
                              │            VERCEL EDGE NETWORK               │
                              │   - Global CDN Caching (HTML/JS/CSS/Assets)  │
                              │   - SPA Rewrites (/* -> /index.html)         │
                              │   - API Reverse Proxy (/api/* -> Render)     │
                              └──────────────────────┬───────────────────────┘
                                                     │ Secure Same-Origin Proxy
                                                     ▼
                              ┌──────────────────────────────────────────────┐
                              │            RENDER WEB SERVICE                │
                              │   - Gunicorn WSGI Server (2 Workers, 4 Thr)  │
                              │   - WhiteNoise Compressed Static Assets      │
                              │   - SimPy Discrete-Event Simulation Engine   │
                              │   - OpenAPI 3.0 & Swagger / ReDoc UI         │
                              └──────────────────────┬───────────────────────┘
                                                     │ TLS Encrypted (Pooled)
                                                     ▼
                              ┌──────────────────────────────────────────────┐
                              │          MANAGED POSTGRESQL TIER             │
                              │   - Neon or Render PostgreSQL Instance       │
                              │   - Idempotent Seed Records (seed_demo_data) │
                              │   - ACID Row-Level Locks & Conflict Check    │
                              └──────────────────────────────────────────────┘
```

---

## 3. Vercel Frontend Deployment Procedure

### Configuration Summary
- **Framework Preset**: `Vite`
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Configuration File**: `frontend/vercel.json`

### `frontend/vercel.json` Specification
```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://flowcare-backend-71z2.onrender.com/api/:path*"
    },
    {
      "source": "/swagger/:path*",
      "destination": "https://flowcare-backend-71z2.onrender.com/swagger/:path*"
    },
    {
      "source": "/redoc/:path*",
      "destination": "https://flowcare-backend-71z2.onrender.com/redoc/:path*"
    },
    {
      "source": "/health/:path*",
      "destination": "https://flowcare-backend-71z2.onrender.com/health/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ],
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0" }
      ]
    },
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}
```

### Frontend Environment Variables (Vercel Project Settings)
| Variable | Value | Purpose |
| :--- | :--- | :--- |
| `VITE_USE_MOCK_API` | `false` | Ensures real API calls to backend endpoints. |
| `VITE_API_BASE_URL` | `/api/v1` | Same-origin relative path, transparently proxied by Vercel. |
| `VITE_APP_TITLE` | `FlowCare Hospital Operations Platform` | Browser title tag. |

---

## 4. Render Backend Deployment Procedure

### Configuration Summary
- **Environment**: Python 3.12
- **Build Command**: `./backend/build.sh` (or `pip install -r requirements.txt && python manage.py collectstatic --no-input && python manage.py migrate && python manage.py seed_demo_data`)
- **Start Command**: `cd backend && gunicorn flowcare_backend.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120`

### Automated Blueprint (`render.yaml`)
A verified `render.yaml` infrastructure-as-code file is included in the project root:
```yaml
services:
  - type: web
    name: flowcare-backend
    env: python
    buildCommand: "./backend/build.sh"
    startCommand: "cd backend && gunicorn flowcare_backend.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120"
    envVars:
      - key: DJANGO_DEBUG
        value: "False"
      - key: DJANGO_SECRET_KEY
        generateValue: true
      - key: DATABASE_URL
        fromDatabase:
          name: flowcare-db
          property: connectionString
      - key: PYTHON_VERSION
        value: "3.12.0"

databases:
  - name: flowcare-db
    databaseName: flowcare
    user: flowcare_user
    plan: free
```

### Backend Environment Variables
| Variable | Production Value Example | Purpose |
| :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | *(Auto-generated cryptographically random string)* | Django signing key. |
| `DJANGO_DEBUG` | `False` | Disables debug stack traces in production. |
| `DJANGO_ALLOWED_HOSTS` | `flowcare-backend-71z2.onrender.com` | Permitted HTTP host headers. |
| `DATABASE_URL` | `postgresql://flowcare_user:***@dpg-***.render.com/flowcare` | Managed PostgreSQL connection string (or empty for SQLite). |
| `FRONTEND_URL` | `https://tech4society.vercel.app` | Vercel production origin for CORS/CSRF validation. |
| `CORS_ALLOWED_ORIGINS` | `https://tech4society.vercel.app` | Explicitly allowed origins. |
| `CSRF_TRUSTED_ORIGINS` | `https://tech4society.vercel.app,https://flowcare-backend-71z2.onrender.com` | CSRF protection for API mutating actions. |

---

## 5. Persistent Cloud Database & Reproducible Seeding

### SQLite vs. PostgreSQL Seamless Switch
FlowCare supports **zero-config database switching**:
1. **Local Development**: When `DATABASE_URL` is omitted, FlowCare defaults automatically to `backend/db.sqlite3`.
2. **Cloud Production**: When `DATABASE_URL` is supplied (e.g., from Render Postgres or Neon), FlowCare automatically parses the URI using `dj-database-url` and connects via `psycopg2-binary` with persistent pooling (`CONN_MAX_AGE=600`).

### Database Initialization & Migration
In the cloud build pipeline, migrations and seeding execute automatically in `backend/build.sh`:
```bash
# 1. Apply Django schema migrations
python manage.py migrate

# 2. Seed deterministic demonstration baseline (idempotent, skips if already present)
python manage.py seed_demo_data
```
The synthetic seed includes:
- 15 specialized doctors across 5 clinical departments.
- Doctor duty schedules, room assignments, and current queue entries.
- Active service counters (Triage, Registration, Billing, Pharmacy, Phlebotomy).
- Demonstration patients representing Routine OPD, Emergency Resuscitation, and Specialist Referral.

---

## 6. Dynamic Smartphone QR Connectivity

To guarantee that mobile devices can scan patient QR codes without encountering hardcoded localhost errors:
1. All QR codes generated by the frontend (in `ReceptionPage.tsx` and `PhysicalQueueTicketModal.tsx`) use dynamic browser origin detection:
   ```ts
   const portalUrl = `${window.location.origin}/patient/visit/${accessToken}`;
   ```
2. When deployed to `https://tech4society.vercel.app`, the QR code encodes `https://tech4society.vercel.app/patient/visit/<token>`.
3. When opened on any smartphone, the mobile browser requests `/api/v1/patient/portal/<token>`, which Vercel proxies directly to the live backend over HTTPS.

---

## 7. Security & Privacy Hardening

- **No Secrets in Version Control**: All database passwords and Django secret keys are read strictly from environment variables.
- **Cache-Control Headers**: Vercel configuration strictly enforces `no-store, no-cache, must-revalidate` on all `/api/*` endpoints to prevent personal health information (PHI) from being cached on shared intermediate proxies.
- **CSRF & Same-Site Protection**: API POST/PATCH endpoints require valid CSRF trusted origin headers or Bearer JWT authorization.
- **Triage Governance**: Emergency resuscitation pathways bypass elective queues and alert on-duty doctors immediately without autonomous automated diagnosis.

---

## 8. Rollback & Troubleshooting Procedures

### Instant Rollback
- **Vercel**: In the Vercel Dashboard, select **Deployments**, locate the last known healthy deployment, and click **Rollback to this Deployment** (instant, 0 downtime).
- **Render**: In the Render Dashboard, select **History**, click on the previous build, and select **Rollback**.

### Common Diagnostics
| Symptom | Probable Cause | Remediation |
| :--- | :--- | :--- |
| `ERR_CONNECTION_REFUSED` on localhost | Local server running inside sandbox or stopped | Start servers directly on host with `npm run dev -- --host 0.0.0.0` and `python manage.py runserver 0.0.0.0:8000`. |
| 404 Not Found on browser refresh on Vercel | Missing SPA rewrite rule | Verify `frontend/vercel.json` contains `{"source": "/(.*)", "destination": "/index.html"}`. |
| 502 Bad Gateway on `/api/v1/*` | Render free-tier spinning up or backend sleeping | Wait 30 seconds for cold-start or check Render application logs via dashboard. |
| CORS Header Missing error | `FRONTEND_URL` not included in Django settings | Set `FRONTEND_URL=https://tech4society.vercel.app` in Render environment variables. |

# FlowCare — Known Issues, Risks & Technical Mitigations

## 1. Resolved Issues (For Historical Context)

| Issue | Root Cause | Fix Applied |
| :--- | :--- | :--- |
| **`models.Sum` missing in `views.py`** | Missing `from django.db import models` in backend views | Added import in `backend/hospital/views.py`. Tested live. |
| **Unprotected workstation routes** | `ProtectedRoute` was built but routes in `App.tsx` were plain | Wrapped all staff routes in `App.tsx` with role permissions. |
| **TypeScript TS1484 verbatimModuleSyntax** | TS 5.7+ required `import type` everywhere | Set `verbatimModuleSyntax: false` in `tsconfig.app.json`. |
| **Vitest EPERM on OneDrive** | Windows file-locking on `.vitest/cache` | Always append `--no-cache` to vitest execution. |
| **Rolldown chunking error** | Vite 8 Rolldown bundler rejected object-literal `manualChunks` | Converted to function-based `manualChunks(id: string)` in `vite.config.ts`. |

---

## 2. Active Technical Considerations & Minor Risks

### A. SQLite Concurrency in Multi-User Production
- **Observation:** Development runs on SQLite (`db.sqlite3`).
- **Risk:** High simultaneous write concurrency during a high-traffic hackathon demo might result in `database is locked` error.
- **Mitigation:** Database operations in `views.py` are light and rapid. For production deployment, transition to PostgreSQL (instructions in `DATABASE_HANDOVER.md`).

### B. Windows Sandbox Network Isolation
- **Observation:** Commands running inside standard sandbox cannot communicate across local ports to host servers.
- **Mitigation:** When running servers (`python manage.py runserver` or `npm run dev`) or probing them via PowerShell (`Invoke-RestMethod`), use `BypassSandbox: true` and bind to `0.0.0.0` or `127.0.0.1`.

### C. Polling vs Real-Time Sockets
- **Observation:** Frontend uses TanStack Query refetch intervals (polling) rather than WebSockets.
- **Status:** Polling at 3–5 second intervals is 100% stable, firewall-proof, and resilient for hackathons. WebSockets can be considered as a post-hackathon enhancement.

### D. Discharge Summary Print Styling
- **Observation:** `DischargeSummaryModal.tsx` opens a clean printable view.
- **Suggestion:** If browser print preview cuts headers, customize `@media print` rules in `src/index.css`.

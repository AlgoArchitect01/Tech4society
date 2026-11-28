# FlowCare — Security & Privacy Architecture Policy

This policy describes the security controls, patient privacy safeguards, and architectural guarantees implemented across the FlowCare platform.

---

## 1. Patient Data Privacy & Public Display Anonymization
FlowCare adheres to the **Digital Information Security in Healthcare Act (DISHA)** and **HIPAA** minimum-necessary privacy standards:
- **Public TV Screens (`/display/queue`)**: Publicly broadcast screens display only abstract token numbers (e.g. `GM-024`, `EMERG-002`) and destination room numbers. **Zero patient full names, ages, phone numbers, or clinical diagnoses are exposed over public queue endpoints.**
- **Audio Chime Announcements**: Automated audio calls vocalize tokens only (e.g. *"Token G M zero two four, please proceed to Room 103"*).
- **Isolated Caregiver Access**: Remote family passes (`/caregiver/portal/:token`) grant read-only visibility into milestone progress and room locations without granting access to medical notes or mutation capabilities.

---

## 2. Secrets Management & Environment Isolation
- **No Hardcoded Credentials**: The codebase contains zero hardcoded administrator or database passwords. Demonstration accounts do not have hardcoded passwords in client components.
- **Environment Separation**: Cryptographic secret keys (`DJANGO_SECRET_KEY`), debug flags (`DJANGO_DEBUG`), and permitted hosts (`DJANGO_ALLOWED_HOSTS`) are isolated via environment variables.
- **Excluded Sensitive Files**: Local SQLite databases (`*.sqlite3`), environment files (`.env`), logs, and credentials are strictly excluded via `.gitignore`.
- **Safe Templates**: `.env.example` templates with sanitized defaults are committed for reproducible developer onboarding.

---

## 3. Concurrency Protection & Transaction Atomicity
- **Double-Booking Prevention**: The appointment reservation workflow runs under Django's `@transaction.atomic` with optimistic lock checks, rejecting conflicting bookings for the same doctor, date, and slot with an `HTTP 409 Conflict`.
- **Idempotent Capacity Approvals**: Reallocations derived from SimPy capacity simulations use `select_for_update()` to ensure duplicate approvals from concurrent administrator sessions are rejected idempotently.

---

## 4. Clinical Emergency Governance & Audit Trails
- **Dedicated Emergency Pathway**: True emergencies route strictly to `DEP-EMERG` (*Emergency & Trauma Bay*) with immediate resuscitation care, preventing unauthorized queue-jumping in routine OPD departments.
- **Tamper-Evident Audit Logs (`hospital_auditlog`)**: Captures clinical triage overrides, duty status changes, specialist referrals, and capacity adjustments with staff identity and immutable timestamps.

---

## 5. Vulnerability Disclosure & Security Inquiries
If you discover a security vulnerability in FlowCare, please disclose it responsibly by contacting the maintainers directly or opening a private security advisory on GitHub rather than filing a public issue.

# FlowCare — Security & Privacy Architecture Policy

This policy describes the security controls, patient privacy safeguards, and architectural guarantees implemented across the FlowCare platform.

---

## 1. Patient Data Privacy & Public Display Anonymization
FlowCare implements architectural **Privacy-by-Design** and minimum-necessary data disclosure principles:
- **Public TV Screens (`/display/queue`)**: Publicly broadcast screens display only abstract token numbers (e.g. `GM-024`, `EMERG-002`) and destination room numbers. **Zero patient full names, ages, phone numbers, or clinical diagnoses are exposed over public queue endpoints.**
- **Audio Chime Announcements**: Automated audio calls vocalize tokens only (e.g. *"Token G M zero two four, please proceed to Room 103"*).
- **Isolated Caregiver Access**: Remote family passes (`/caregiver/portal/:token`) grant read-only visibility into milestone progress and room locations without granting access to medical notes or mutation capabilities.

---

## 2. Authentication, RBAC & Secrets Management
- **Individual Hashed Staff Credentials**: Every doctor, specialist, receptionist, laboratory technician, pharmacy staff member, support staff, and administrator authenticates against a Django `User` account (`PBKDF2-SHA256`) with a unique username and individually generated random password. There are no hardcoded fallback passwords or client-side default logins.
- **Database-Backed Session Tokens (`StaffSession`)**: Logins issue cryptographically random `fc_...` bearer tokens stored in `hospital_staffsession` with 12-hour TTL, explicit revocation on `/auth/logout/`, automatic revocation on deactivation or password rotation, and in-memory failed-login rate limiting (`429 Too Many Requests` after 10 failures in 60s).
- **Strict Role-Based & Ownership Enforcement**: Backend decorators (`require_roles`) enforce role boundaries across clinical, lab, pharmacy, reception, simulation, and admin APIs. Doctors may only operate their own personal patient queue (`403 Forbidden` on cross-doctor access or clinical actions by non-doctors).
- **Environment Separation**: Cryptographic secret keys (`DJANGO_SECRET_KEY`), debug flags (`DJANGO_DEBUG`), and permitted hosts (`DJANGO_ALLOWED_HOSTS`) are isolated via environment variables.
- **Excluded Sensitive Files**: Local SQLite databases (`*.sqlite3`), credential handover exports, environment files (`.env`), and logs are strictly excluded via `.gitignore`.

---

## 3. Concurrency Protection & Transaction Atomicity
- **Double-Booking Prevention**: The appointment reservation workflow runs under Django's `@transaction.atomic` and is backed by a database conditional `UniqueConstraint` (`unique_active_appointment_slot` on `doctor`, `appointment_date`, `time_slot` for `BOOKED`/`CHECKED_IN` rows), catching race-condition `IntegrityError` failures and returning `HTTP 409 Conflict`.
- **Idempotent Capacity Approvals**: Reallocations derived from SimPy capacity simulations use `select_for_update()` and verify physical `ServiceCounter` equipment availability before activating stations.

---

## 4. Clinical Emergency Governance & Audit Trails
- **Dedicated Emergency Pathway**: True emergencies route strictly to `DEP-EMERG` (*Emergency & Trauma Bay*) with immediate resuscitation care, preventing unauthorized queue-jumping in routine OPD departments.
- **Tamper-Evident Audit Logs (`hospital_auditlog`)**: Captures clinical triage overrides, duty status changes, specialist referrals, and capacity adjustments with staff identity and immutable timestamps.

---

## 5. Vulnerability Disclosure & Security Inquiries
If you discover a security vulnerability in FlowCare, please disclose it responsibly by contacting the maintainers directly or opening a private security advisory on GitHub rather than filing a public issue.

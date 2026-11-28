# FlowCare — Database Handover & Schema Specification

## 1. Database Configuration
- **Current Development Engine:** SQLite 3 (`backend/db.sqlite3`, ~294 KB).
- **Production Target:** PostgreSQL 15 / 16.
- **ORM:** Django Object-Relational Mapper (ORM).

### Postgres Transition (When moving to production):
In `backend/flowcare_backend/settings.py`, replace `DATABASES['default']` with:
```python
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.environ.get('DB_NAME', 'flowcare'),
        'USER': os.environ.get('DB_USER', 'flowcare_user'),
        'PASSWORD': os.environ.get('DB_PASSWORD', ''),
        'HOST': os.environ.get('DB_HOST', 'localhost'),
        'PORT': os.environ.get('DB_PORT', '5432'),
    }
}
```

---

## 2. Schema Models

The schema consists of 10 interconnected clinical models:

```
[Department] 1 ──── * [ServiceCounter]
     │ 1
     ├───── * [Doctor]
     ├───── * [Staff]
     └───── * [QueueEntry]
                 │ *
                 │ 1
[Patient] 1 ──── * [Visit] 1 ──── * [JourneyStage]
                     │ 1
                     ├───── * [Notification]
                     └───── * [QueueEntry]
```

### Detailed Models Summary:
1. **Department:** `id`, `name`, `code`, `floor`, `location`, `total_counters`, `active_counters`, `avg_service_duration_minutes`, `estimated_wait_minutes`, `congestion_level` (`OPTIMAL`, `MODERATE`, `BUSY`, `CRITICAL`).
2. **Doctor:** `id`, `name`, `department` (FK), `room_number`, `is_available`, `active_patient` (FK).
3. **ServiceCounter:** `id`, `department` (FK), `counter_name`, `service_type`, `is_active`, `is_occupied`, `has_equipment`, `assigned_staff_name`.
4. **Staff:** `id`, `name`, `role`, `department` (FK), `qualifications`, `is_on_duty`.
5. **Patient:** `id`, `full_name`, `age`, `gender`, `contact_number`, `created_at`.
6. **Visit:** `id`, `patient` (FK), `token`, `access_token`, `status` (`WAITING`, `ACTIVE`, `COMPLETED`, `CANCELLED`), `priority` (`NORMAL`, `URGENT`, `EMERGENCY`), `current_department` (FK), `registered_at`, `completed_at`.
7. **JourneyStage:** `id`, `visit` (FK), `department` (FK), `stage_name`, `status` (`WAITING`, `IN_PROGRESS`, `COMPLETED`, `SKIPPED`), `started_at`, `completed_at`, `instructions`.
8. **QueueEntry:** `id`, `visit` (FK), `patient` (FK), `department` (FK), `token`, `status` (`WAITING`, `CALLED`, `IN_SERVICE`, `REFERRED`, `COMPLETED`), `priority`, `position`, `estimated_wait_minutes`, `consultation_round`, `requested_service`.
9. **Recommendation:** `id`, `department` (FK), `current_counters`, `recommended_counters`, `estimated_wait_reduction_percent`, `status` (`PENDING`, `APPROVED`, `REJECTED`).
10. **Notification:** `id`, `visit` (FK), `title`, `message`, `notification_type` (`INFO`, `WARNING`, `SUCCESS`, `CRITICAL`), `timestamp`.

---

## 3. Existing Synthetic Seed Data
- **Demo Patient:** Rahul Sharma (`PT-1001`), Visit `VIS-2026-0001`, Token `GM-024`, Access Token `demo-access-token`.
- **Congestion Dataset:** 30 synthetic queued patients in Diagnostic Laboratory (`DEP-LAB`) to demonstrate real-time congestion alert and SimPy capacity recommendation.
- **Seeding Script:** `backend/seed.py` can be safely re-run to reset to initial hackathon baseline if needed.

---

## 4. Backup & Restoration Procedures

### SQLite Backup (Current Development):
```bash
# To create backup:
copy backend\db.sqlite3 backend\db.sqlite3.backup

# To restore backup:
copy backend\db.sqlite3.backup backend\db.sqlite3
```

### Django Fixture Export / Import (Platform Independent):
```bash
# Dump complete data to JSON:
cd backend
python manage.py dumpdata hospital --indent 2 > hospital_data.json

# Restore from JSON fixture:
python manage.py loaddata hospital_data.json
```

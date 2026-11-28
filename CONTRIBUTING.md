# Contributing to FlowCare

Thank you for contributing to FlowCare! This guide outlines our development workflow, coding conventions, and verification steps.

---

## 1. Development Principles
- **Patient Safety & Privacy First**: Never expose Personally Identifiable Information (PII) on public displays or unauthenticated endpoints.
- **Strict Clinical Governance**: Do not allow emergency patients to disrupt OPD queues; emergency cases must route to `DEP-EMERG`.
- **Light Healthcare Theme**: Adhere strictly to the hospital design system (`#FFFFFF` clinical white, `#0077B6` medical blue, `#0D9488` healthcare teal, `#123047` navy).
- **Reproducible Data**: Never commit local `db.sqlite3` files. All demonstration data must be seeded via `python manage.py seed_demo`.

---

## 2. Local Environment Setup

### Backend (Django 6.1)
```bash
cd backend
python -m venv venv
venv\Scripts\activate       # Windows (or: source venv/bin/activate on Linux/Mac)
pip install -r requirements.txt # or install django djangorestframework django-cors-headers simpy numpy pandas

python manage.py migrate
python manage.py seed_demo
python manage.py runserver 0.0.0.0:8000
```

### Frontend (React 19 + Vite)
```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

---

## 3. Pre-Commit Verification Checklist

Before submitting a Pull Request, you must verify that all automated checks pass locally:

1. **Frontend Automated Tests (Vitest)**:
   ```bash
   cd frontend
   npx vitest run --no-cache
   ```
   *Expected*: 40/40 tests passing.

2. **Frontend Type Check & Production Build**:
   ```bash
   cd frontend
   npm run build
   ```
   *Expected*: 0 TypeScript errors, clean build in `dist/`.

3. **Backend Automated Tests (Django)**:
   ```bash
   cd backend
   python manage.py test hospital
   ```
   *Expected*: 11/11 tests passing.

4. **Migration Consistency Check**:
   ```bash
   cd backend
   python manage.py makemigrations --check --dry-run
   ```
   *Expected*: `No changes detected`.

---

## 4. Git Commit Conventions
Follow conventional commit formats:
- `feat: add pediatric triage questionnaire`
- `fix: resolve appointment slot conflict edge case`
- `test: add unit tests for specialist referral`
- `docs: update API contract for caregiver portal`

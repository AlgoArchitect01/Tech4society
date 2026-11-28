# FlowCare — Setup & Execution Guide

Follow these verified instructions to set up, run, and verify the FlowCare platform.

## 1. Prerequisites
- **Node.js:** v20.x or v22.x
- **Python:** v3.12.x or v3.13.x
- **Package Managers:** `npm` (Node) and `pip` (Python)
- **Git** (optional for version control)

---

## 2. Backend Setup & Startup

### Step 1: Open Terminal in `backend/`
```bash
cd backend
```

### Step 2: Install Python Dependencies
```bash
pip install django djangorestframework django-cors-headers simpy
```

### Step 3: Run Database Migrations
```bash
python manage.py makemigrations hospital
python manage.py migrate
```

### Step 4: Seed Initial Data
```bash
python seed.py
```
*Output will confirm seeding of 4 departments, 3 doctors, 5 counters, 3 staff, demo patient Rahul Sharma, and 30 queued lab patients.*

### Step 5: Start Django Development Server
```bash
python manage.py runserver 0.0.0.0:8000
```
*The backend API will be accessible at `http://127.0.0.1:8000/api/v1/`.*

---

## 3. Frontend Setup & Startup

### Step 1: Open Terminal in `frontend/`
```bash
cd frontend
```

### Step 2: Install Node Dependencies
```bash
npm install
```

### Step 3: Environment Configuration
Verify that `frontend/.env` contains:
```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_USE_MOCK_API=false
```
*(To run in standalone mock mode without backend, set `VITE_USE_MOCK_API=true`)*.

### Step 4: Start Frontend Vite Server
```bash
npm run dev -- --host 0.0.0.0 --port 5173
```
*The web application will be accessible at `http://localhost:5173`.*

---

## 4. Verification Commands

### Run Frontend Automated Tests
```bash
cd frontend
npx vitest run --no-cache
```

### Run Frontend Production Build Check
```bash
cd frontend
npm run build
```

### Run Django System Check
```bash
cd backend
python manage.py check
```

---

## 5. Docker Compose Deployment (Single Command)

From the project root (`c:\Users\prati\OneDrive\Desktop\TECH4SOCIETY`):
```bash
docker-compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000`

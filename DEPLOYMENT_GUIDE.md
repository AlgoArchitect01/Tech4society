# FlowCare — Deployment and Operations Guide

This guide describes how to deploy and operate the FlowCare platform in development, demonstration, and containerized production environments.

---

## 1. System Architecture & Port Mapping

| Service | Internal Port | Host Port | Protocol | Description |
| :--- | :---: | :---: | :---: | :--- |
| **Frontend (Vite / Nginx)** | `5173` / `80` | `5173` | HTTP | React UI, Accessibility, Digital Twin |
| **Backend (Django REST)** | `8000` | `8000` | HTTP | Core API, Auth, Triage, SimPy Simulation |
| **SQLite Database** | N/A | Local File | File IO | Relational store at `backend/db.sqlite3` |

---

## 2. Environment Configuration

### Backend Environment Variables (`backend/.env` or Docker `environment:`)
- `DJANGO_SECRET_KEY`: Secret key for cryptographic signing in production.
- `DJANGO_DEBUG`: `True` for development, `False` for production.
- `DJANGO_ALLOWED_HOSTS`: Comma-separated list of permitted host headers (e.g. `localhost,127.0.0.1,flowcare.hospital`).
- `CORS_ALLOWED_ORIGINS`: Comma-separated list of allowed frontend origins (e.g. `http://localhost:5173,http://localhost:80`).
- `CSRF_TRUSTED_ORIGINS`: Comma-separated list of trusted CSRF origins.

### Frontend Environment Variables (`frontend/.env`)
- `VITE_API_BASE_URL`: Relative path `/api/v1` (enables seamless reverse proxy on local and mobile devices).
- `VITE_USE_MOCK_API`: `false` (forces live Django REST API connection).
- `VITE_APP_TITLE`: Application header brand string.

---

## 3. Deployment Modes

### Mode A: Docker Compose (Recommended for Judges & Production)
The multi-container configuration starts both the backend API and frontend Nginx server with a single command.

```bash
# 1. From project root
docker-compose up --build -d

# 2. View running containers
docker-compose ps

# 3. View logs
docker-compose logs -f
```

- Web Application: `http://localhost:5173`
- Backend API: `http://localhost:8000/api/v1/`

### Mode B: Local Development (Bare Metal)

#### Backend Setup
```bash
cd backend
python -m venv venv
venv\Scripts\activate       # Windows (or: source venv/bin/activate on Linux/macOS)
pip install django djangorestframework django-cors-headers simpy numpy pandas

python manage.py migrate
python seed.py
python seed_specialists.py
python manage.py runserver 0.0.0.0:8000
```

#### Frontend Setup
```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

---

## 4. Reverse Proxy Configuration

To eliminate CORS issues and allow external mobile devices (e.g. smartphones scanning patient QR codes) to communicate with the backend, FlowCare uses same-origin reverse proxying:

### Development (Vite Proxy in `vite.config.ts`)
```ts
server: {
  host: '0.0.0.0',
  port: 5173,
  proxy: {
    '/api': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: true,
    },
  },
}
```

### Production (Nginx Proxy in `frontend/nginx.conf`)
```nginx
location /api/ {
    proxy_pass http://backend:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

---

## 5. Mobile QR Access Setup for LAN Demonstrations

1. Determine your computer's LAN IP address:
   - Windows: `ipconfig` (e.g. `192.168.1.15`)
   - Linux/Mac: `ip addr` or `ifconfig`
2. Open the FlowCare web app on your phone:
   `http://192.168.1.15:5173`
3. Scan a patient token QR code using the phone camera.
4. The patient portal opens immediately, querying `/api/v1/...` on the host machine without network errors.

# InteractUp Nexus

Full-stack web platform for InteractUp Nexus combining a multi-page React/TypeScript/Vite public website, Role-Based Staff Portals (Admin and Team dashboards), and a FastAPI + SQLAlchemy 2.x + Alembic + MySQL 8.x backend.

## Architecture Overview

- **Frontend (Repository Root, deployed on Vercel):**
  - React 19, TypeScript, Vite 8, Vitest + React Testing Library.
  - Multi-page public routes (`/`, `/ecosystem`, `/immersion`, `/projects`, `/community`, `/streak`, `/announcements`).
  - Protected staff portals (`/admin/login`, `/admin`, `/team/login`, `/team/dashboard`) with light/dark theme persistence (`ThemeProvider`) and portal-mounted inquiry inspection drawer.
  - SPA fallback routing and baseline security headers configured in [vercel.json](vercel.json).
- **Backend (`backend/`, FastAPI + MySQL 8.x):**
  - Versioned REST API under `/api/v1` and readiness/liveness probe at `/health`.
  - Argon2id password hashing (`pwdlib`), HS256 JWT access tokens, single-use rotating refresh tokens with HttpOnly cookie + double-submit CSRF support, account lockout, sliding-window rate limiting, and audit logging.
  - Database schema managed via Alembic migrations in `backend/migrations/`.

## Prerequisites

- **Node.js** `>= 20` and `npm`
- **Python** `>= 3.12`
- **MySQL Server** `8.0.x`

## Local Setup

### 1. Provision MySQL Databases

Follow [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) to create `interactup_nexus` and `interactup_nexus_test` (with least-privilege application and test users). Never run test suites against the production database.

### 2. Backend Setup (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Populate DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET_KEY, and IP_HASH_PEPPER in backend/.env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.scripts.seed_catalog
# Optional: create initial staff user via interactive CLI or ADMIN_* env variables
.\.venv\Scripts\python.exe -m app.scripts.seed_admin
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

> Never commit `backend/.env` or actual secrets to Git. See [backend/.env.example](backend/.env.example) for required variables.

### 3. Frontend Setup (Repository Root)

```powershell
npm install
npm run dev
```

When `VITE_API_BASE_URL` is unset/empty, Vite proxies `/api`, `/health`, `/docs`, and `/redoc` to `http://127.0.0.1:8000` (see [vite.config.ts](vite.config.ts)).

## Verification Commands

```powershell
# Frontend lint, typecheck, unit/integration tests, and production bundle
npm run lint
npx tsc -b
npm run test
npm run build

# Backend tests (SQLite isolated mode)
Set-Location backend
..\.venv-1\Scripts\python.exe -m pytest -v

# Backend tests against dedicated MySQL test DB (adjust venv path if using backend/.venv)
$env:TEST_DATABASE_URL="mysql+pymysql://interactup_test:PASSWORD@127.0.0.1:3306/interactup_nexus_test?charset=utf8mb4"
.\.venv\Scripts\python.exe -m pytest -v
```

## Production Deployment

See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) and [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for Vercel SPA + backend API proxy/subdomain configuration, HTTPS cookie/CSRF requirements, OpenAPI hardening, MySQL migration steps, and current feature scope.

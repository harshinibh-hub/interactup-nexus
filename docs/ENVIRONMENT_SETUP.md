# InteractUp Nexus — Environment & MySQL Setup Guide

## 1. Prerequisites

- **Node.js** `>= 20` (verified on `v26.15.0` / `npm 11.21.3`)
- **Python** `>= 3.12` (verified on `Python 3.14.6`)
- **MySQL Server** `8.0.x` (verified on `MySQL 8.0.46`)

---

## 2. MySQL 8.x Database Initialization

Connect to your MySQL 8.x server as an administrator and run the following SQL to create dedicated application and test databases with least-privilege users (`utf8mb4` / `utf8mb4_unicode_ci`):

```sql
CREATE DATABASE IF NOT EXISTS interactup_nexus
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS interactup_nexus_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- Replace passwords with strong generated secrets before executing:
CREATE USER IF NOT EXISTS 'interactup_dev'@'localhost' IDENTIFIED BY 'REPLACE_WITH_DEV_PASSWORD';
CREATE USER IF NOT EXISTS 'interactup_dev'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_DEV_PASSWORD';

CREATE USER IF NOT EXISTS 'interactup_test'@'localhost' IDENTIFIED BY 'REPLACE_WITH_TEST_PASSWORD';
CREATE USER IF NOT EXISTS 'interactup_test'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_TEST_PASSWORD';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON interactup_nexus.* TO 'interactup_dev'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES, DROP
  ON interactup_nexus.* TO 'interactup_dev'@'127.0.0.1';

GRANT ALL PRIVILEGES ON interactup_nexus_test.* TO 'interactup_test'@'localhost';
GRANT ALL PRIVILEGES ON interactup_nexus_test.* TO 'interactup_test'@'127.0.0.1';

FLUSH PRIVILEGES;
```

---

## 3. Backend Setup (`backend/`)

1. Create and activate the virtual environment:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
2. Create `backend/.env` from `backend/.env.example` and configure:
   - `DATABASE_URL` pointing to `interactup_nexus`
   - `TEST_DATABASE_URL` pointing to `interactup_nexus_test`
   - `JWT_SECRET_KEY` generated via `python -c "import secrets; print(secrets.token_hex(64))"`
   - `IP_HASH_PEPPER` generated via `python -c "import secrets; print(secrets.token_hex(32))"`
   - `CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`
3. Run Alembic migrations from clean DB:
   ```powershell
   alembic upgrade head
   ```
4. Seed canonical Ecosystem initiatives & Live Project tracks:
   ```powershell
   python -m app.scripts.seed_catalog
   ```
5. (Optional) Create an initial staff operator account (interactive prompt or env vars, never committed):
   ```powershell
   python -m app.scripts.seed_admin
   ```
6. Start the FastAPI server:
   ```powershell
   uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
   - Health probe: `http://127.0.0.1:8000/health`
   - OpenAPI docs (development): `http://127.0.0.1:8000/docs`

---

## 4. Frontend Setup (Repository Root)

1. Copy `.env.example` to `.env.local` (or rely on the Vite dev proxy `/api -> http://127.0.0.1:8000` when `VITE_API_BASE_URL` is omitted):
   ```powershell
   npm install
   npm run dev
   ```
2. Production verification commands:
   ```powershell
   npm run lint
   npm run test
   npm run build
   ```

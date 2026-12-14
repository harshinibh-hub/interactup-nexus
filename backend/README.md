# InteractUp Nexus Backend

FastAPI + SQLAlchemy 2.x + Alembic + MySQL 8.x backend for InteractUp Nexus.

## Quick Start

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env with your MySQL credentials and generated secrets
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.scripts.seed_catalog
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

## Running Tests

```powershell
# SQLite isolated mode
.\.venv\Scripts\python.exe -m pytest -v

# Against dedicated MySQL 8.x test database
$env:TEST_DATABASE_URL="mysql+pymysql://interactup_test:PASSWORD@127.0.0.1:3306/interactup_nexus_test?charset=utf8mb4"
.\.venv\Scripts\python.exe -m pytest -v
```

See `../docs/` for full architecture, schema, ER diagram, API, security, setup, testing, and deployment documentation.

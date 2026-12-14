# InteractUp Nexus — Production Deployment Guide

## 1. Environment Hardening Checklist

Before deploying with `APP_ENV=production`:
1. Set `APP_ENV="production"` and `DEBUG=false`.
2. Set `ENABLE_OPENAPI_DOCS=false` unless internal docs are intentionally gated behind network access.
3. Generate cryptographically strong secrets (`JWT_SECRET_KEY` >= 32 chars, `IP_HASH_PEPPER` >= 16 chars) stored in your hosting platform's secret manager (never in Git or frontend `.env` files).
4. Set `CORS_ALLOWED_ORIGINS` strictly to your deployed frontend origin(s), e.g., `https://interactup.in,https://www.interactup.in`.
5. Configure `DATABASE_URL` with your managed MySQL 8.x host, TLS/SSL query options if required by your cloud provider, and a dedicated non-root database account.
6. Set `TRUST_PROXY_HEADERS=true` **only** when running behind a trusted reverse proxy (Nginx, Cloudflare, AWS ALB) that overwrites `X-Forwarded-For`.

---

## 2. Database Migration Strategy

- Always back up the MySQL database before applying schema changes.
- Run migrations as an explicit release step before starting new application instances:
  ```bash
  cd backend
  alembic upgrade head
  python -m app.scripts.seed_catalog
  ```
- Never run `Base.metadata.drop_all()` or destructive resets in production startup hooks.

---

## 3. Running Backend & Frontend in Production

### Backend (FastAPI + Uvicorn/Gunicorn)
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```
*(Note: If scaling beyond 1 worker process, replace the in-memory `SlidingWindowRateLimiter` with a Redis-backed rate limiter so rate-limit windows are shared across workers; see `KNOWN_LIMITATIONS.md`.)*

### Frontend (Static Vite Bundle)
```bash
VITE_API_BASE_URL=https://api.yourdomain.example npm run build
```
Deploy the compiled `dist/` directory behind your CDN / Nginx reverse proxy. If serving frontend and backend under the same domain (`https://interactup.in` + `/api/v1/*`), set `VITE_API_BASE_URL=""` at build time so requests stay same-origin.

---

## 4. Database Backup & Recovery Guidance

- **Logical Backups (`mysqldump`):** Schedule daily consistent InnoDB snapshots without locking tables:
  ```bash
  mysqldump --single-transaction --routines --triggers --set-gtid-purged=OFF -u backup_user -p interactup_nexus > backup_$(date +%F).sql
  ```
- **Point-in-Time Recovery (PITR):** On managed MySQL (AWS RDS, Cloud SQL, Azure Database for MySQL), enable automated daily snapshots and binary log retention (>= 7 days).
- **Restore Verification:** Periodically verify backups by restoring into a staging database and checking `alembic current` plus row counts across `inquiries`, `immersion_inquiry_details`, `project_inquiry_details`, and `security_audit_logs`.

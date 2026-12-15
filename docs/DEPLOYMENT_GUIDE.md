# InteractUp Nexus — Production Deployment Guide

## 1. Environment Hardening Checklist

Before deploying the FastAPI backend with `APP_ENV="production"`:
1. Set `APP_ENV="production"` and `DEBUG=false`.
2. Omit `ENABLE_OPENAPI_DOCS` or set `ENABLE_OPENAPI_DOCS=false` (production automatically disables `/docs`, `/redoc`, and `/api/v1/openapi.json` unless explicitly set to `true`).
3. Generate cryptographically strong secrets (`JWT_SECRET_KEY` >= 32 chars, `IP_HASH_PEPPER` >= 16 chars) stored in your hosting platform's secret manager (never in Git or frontend environment variables).
4. Set `CORS_ALLOWED_ORIGINS` strictly to your deployed frontend origin(s), e.g., `https://interactup.in,https://www.interactup.in`. Wildcard `*` is rejected on startup.
5. Configure `DATABASE_URL` with your managed MySQL 8.x host, TLS/SSL query options if required by your cloud provider, and a dedicated non-root database account.
6. Set `TRUST_PROXY_HEADERS=true` when running behind a trusted TLS-terminating reverse proxy (Vercel rewrites, Render, Railway, AWS ALB, Cloudflare, Nginx) so `X-Forwarded-For`, `X-Forwarded-Proto`, and `X-Forwarded-Host` are honored for cookie `Secure` flags and origin verification.

---

## 2. Vercel Frontend & Backend Hosting Compatibility

The frontend is a client-side React SPA hosted on Vercel (configured in `vercel.json`), while the FastAPI backend runs on a Python-capable host (Render, Railway, Fly.io, Cloud Run, EC2/VM) connected to managed MySQL 8.x.

### Direct SPA Routing (Included in `vercel.json`)

`vercel.json` includes a catch-all SPA rewrite so direct browser navigation and refreshes on `/ecosystem`, `/immersion`, `/projects`, `/community`, `/streak`, `/announcements`, `/admin`, `/admin/login`, `/team/login`, and `/team/dashboard` serve `/index.html` instead of HTTP 404.

### Recommended API & Cookie Routing Topologies

Staff authentication uses an `HttpOnly` refresh cookie (`interactup_refresh_token`, `SameSite=Lax` by default) plus a JS-readable double-submit CSRF cookie (`interactup_csrf_token`). Because browsers restrict cross-site cookies and cross-origin `document.cookie` reads, choose one of these two production topologies:

- **Option A — Same-Origin Proxy via Vercel Rewrites (Recommended, works on `.vercel.app` and custom domains):**
  1. Add `/api/:path*` and `/health` proxy rewrites in `vercel.json` **before** the SPA catch-all rule:
     ```json
     { "source": "/api/:path*", "destination": "https://api.your-backend-host.example/api/:path*" },
     { "source": "/health", "destination": "https://api.your-backend-host.example/health" }
     ```
  2. Leave `VITE_API_BASE_URL` unset (or empty `""`) in Vercel Environment Variables so API requests go to the same origin (`/api/v1/...`).
  3. On the backend, set `TRUST_PROXY_HEADERS=true` and `CORS_ALLOWED_ORIGINS="https://your-vercel-domain.example"`.
  4. Keep `COOKIE_SAMESITE="lax"` and `COOKIE_DOMAIN=""`.
- **Option B — Same-Parent Custom Domain Subdomains (`https://interactup.in` + `https://api.interactup.in`):**
  1. Set `VITE_API_BASE_URL=https://api.interactup.in` in Vercel build environment variables.
  2. Set `CORS_ALLOWED_ORIGINS="https://interactup.in,https://www.interactup.in"`.
  3. Set `COOKIE_DOMAIN=".interactup.in"`, `COOKIE_SAMESITE="lax"`, and `TRUST_PROXY_HEADERS=true` on the backend so `document.cookie` on `interactup.in` can read `interactup_csrf_token` cleanly across subdomains.

> Calling a third-party domain directly (e.g., `*.vercel.app` -> `*.onrender.com`) without Option A or Option B causes modern browsers to block cookies/CSRF reads across sites.

---

## 3. Database Migration Strategy

- Always back up the MySQL database before applying schema changes.
- Run migrations as an explicit release step before starting new application instances:
  ```bash
  cd backend
  alembic upgrade head
  python -m app.scripts.seed_catalog
  ```
- Never run `Base.metadata.drop_all()` or destructive resets against production databases.

---

## 4. Running Backend & Frontend Builds in Production

### Backend (FastAPI + Uvicorn, no `--reload`)
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```
*(Note: If scaling beyond 1 worker process, replace the in-memory `SlidingWindowRateLimiter` with a Redis-backed rate limiter so rate-limit windows are shared across workers; see `KNOWN_LIMITATIONS.md`.)*

### Frontend (Vercel / Static Vite Bundle)
```bash
npm run build
```
Never place backend secrets (`JWT_SECRET_KEY`, `IP_HASH_PEPPER`, `DATABASE_URL`) into `VITE_*` variables; Vite embeds all `VITE_*` values into the public browser bundle.

---

## 5. Database Backup & Recovery Guidance

- **Logical Backups (`mysqldump`):** Schedule daily consistent InnoDB snapshots without locking tables:
  ```bash
  mysqldump --single-transaction --routines --triggers --set-gtid-purged=OFF -u backup_user -p interactup_nexus > backup_$(date +%F).sql
  ```
- **Point-in-Time Recovery (PITR):** On managed MySQL (AWS RDS, Cloud SQL, Azure Database for MySQL), enable automated daily snapshots and binary log retention (>= 7 days).
- **Restore Verification:** Periodically verify backups by restoring into a staging database and checking `alembic current` plus row counts across `inquiries`, `immersion_inquiry_details`, `project_inquiry_details`, `users`, and `security_audit_logs`.

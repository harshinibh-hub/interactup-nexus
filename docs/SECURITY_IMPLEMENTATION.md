# InteractUp Nexus — Security Implementation

## 1. Architectural Security Boundary (No Exposed Admin UI)

To prevent exposing confidential internal portals or operational logic inside public client bundles:
- The Vite React frontend (`src/`) contains **zero** admin interfaces, hidden admin routes, staff login forms, database credentials, or JWT secrets.
- Public routes only expose read-only reference catalogs and `POST /api/v1/inquiries`.
- There is **no** public `GET /api/v1/inquiries` endpoint; retrieving or updating inquiries strictly requires backend-verified staff authentication (`Authorization: Bearer <JWT>`).

---

## 2. Implemented Controls

| Control Area | Implementation |
|---|---|
| **Input Validation & Mass Assignment** | Strict Pydantic v2 schemas with `ConfigDict(extra="forbid")`, regex phone validation, length caps, control-character stripping, and cross-field validation. |
| **SQL Injection Prevention** | 100% parameterized SQLAlchemy 2.x ORM queries, escaped `LIKE` search patterns (`escape="\\"`), and server-side column sorting whitelists. |
| **Server-Derived Pricing & Identity** | Immersion cohort estimates (`₹500 × students × days`) and inquiry `reference_code` / `status` / `public_id` are calculated strictly server-side; browser-supplied prices or roles are rejected. |
| **Password Hashing** | Argon2id (`pwdlib` + `argon2-cffi`). Staff provisioning script (`seed_admin.py`) enforces minimum 12 chars with uppercase, lowercase, digit, and symbol complexity. |
| **Token Lifecycle** | Short-lived HS256 JWT access tokens (`15m` default) validated with `iss`, `aud`, `exp`, `iat`, `type` claims. Opaque refresh tokens (`48` bytes entropy) stored only as SHA-256 digests with single-use rotation and automatic全-session revocation on token reuse detection. |
| **Brute-Force Lockout** | Failed staff logins increment `failed_login_attempts` and lock accounts for `AUTH_LOCKOUT_MINUTES` (`15m` default) after `AUTH_MAX_FAILED_ATTEMPTS` (`5` default), returning `423 ACCOUNT_LOCKED`. |
| **Role-Based Access Control (RBAC)** | `admin` vs `coordinator` enforced on backend dependencies and service logic; coordinators cannot read `security_audit_logs`, archive inquiries, or reassign inquiries (`403 FORBIDDEN`). |
| **Abuse & Spam Protection** | Sliding-window rate limiting on `/inquiries`, `/auth/login`, and `/auth/refresh`; SHA-256 duplicate submission detection within `INQUIRY_DUPLICATE_WINDOW_MINUTES`; hidden `website` honeypot field; `BodySizeLimitMiddleware` (`65536` bytes default). |
| **CORS & Security Headers** | Explicit `CORS_ALLOWED_ORIGINS` (wildcard `*` rejected at config validation); `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/auth/*` and `/admin/*`. |
| **Safe Logging & Error Handling** | Request correlation via `X-Request-ID`; structured JSON logs strip sensitive keys (`password`, `token`, `secret`, `database_url`); global exception handlers return sanitized JSON without stack traces or SQL details; client IPs are HMAC-SHA256 hashed (`IP_HASH_PEPPER`). |
| **Production Startup Guards** | `Settings` refuses to boot with `APP_ENV=production` if `DEBUG=true`, placeholder `CHANGE_ME` values remain, secrets are short, or wildcard CORS is configured. |

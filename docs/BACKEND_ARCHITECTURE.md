# InteractUp Nexus — Backend Architecture

## 1. Architectural Overview

InteractUp Nexus pairs the existing **React 19 + TypeScript + Vite 8** public frontend (kept in-place at repository root) with a modular **Python + FastAPI + SQLAlchemy 2.x + Alembic + MySQL 8.x** backend in `backend/`.

### Key Design Principles

1. **Preserve Existing Frontend UX:** The existing components, routes/sections, animations, theme persistence, deterministic `PathwayCompass`, and client-side `ImmersionEstimator` calculation remain intact.
2. **Real Backend Requirements Only:** Persistent storage and APIs are scoped strictly to actual business needs:
   - Validated public inquiry submission (`general`, `initiative`, `brand_collaboration`, `live_project`, `immersion`).
   - Canonical read-only reference catalogs (`ecosystem_initiatives` and `live_project_tracks`) enforcing foreign-key integrity.
   - Protected staff authentication & inquiry triage APIs, strictly isolated from the public frontend bundle.
3. **Strict Layering:**
   - **Routes (`backend/app/api/routes/`):** Thin HTTP transport adapters (validation, dependency injection, response serialization). Zero SQL or domain business logic.
   - **Services (`backend/app/services/`):** Business rules, RBAC enforcement, server-side pricing calculation (`₹500/student/day`), duplicate fingerprinting, token rotation, and audit recording.
   - **Repositories (`backend/app/repositories/`):** Parameterized SQLAlchemy 2.x ORM queries and eager relationship loading.
   - **Models (`backend/app/models/`):** Normalized InnoDB relational schema (`utf8mb4_unicode_ci`, UTC `DATETIME(6)`, explicit FKs, check constraints, and composite indexes).
   - **Schemas (`backend/app/schemas/`):** Separate Pydantic v2 request (`extra="forbid"`) and response models.
   - **Middleware (`backend/app/middleware/`):** Pure ASGI payload size enforcement (`BodySizeLimitMiddleware`), request ID correlation (`RequestContextMiddleware`), OWASP security headers (`SecurityHeadersMiddleware`), and explicit CORS (`CORSMiddleware`).

---

## 2. Backend Module Layout

```text
backend/
├── alembic.ini
├── requirements.txt
├── .env.example
├── README.md
├── app/
│   ├── main.py                      # FastAPI app factory, lifespan, middleware stack
│   ├── api/
│   │   ├── router.py                # Aggregates /api/v1 routes
│   │   ├── dependencies/
│   │   │   ├── auth.py              # Bearer JWT validation, RBAC guards, IP resolution
│   │   │   ├── database.py          # Request-scoped transactional DB session & settings
│   │   │   └── rate_limit.py        # Sliding-window rate-limiting dependencies
│   │   └── routes/
│   │       ├── health.py            # /health and /api/v1/health DB connectivity probe
│   │       ├── ecosystem.py         # /api/v1/ecosystem/initiatives & /api/v1/projects/tracks
│   │       ├── inquiries.py         # POST /api/v1/inquiries
│   │       ├── auth.py              # Staff login, refresh, logout, profile
│   │       └── admin_inquiries.py   # Protected inquiry triage & audit log endpoints
│   ├── core/
│   │   ├── config.py                # Pydantic Settings with production safety checks
│   │   ├── exceptions.py            # Typed domain errors & sanitized JSON error envelopes
│   │   ├── logging.py               # Structured JSON logs with request_id & secret redaction
│   │   ├── rate_limiter.py          # Thread-safe sliding-window rate limiter
│   │   └── security.py              # Argon2id hashing, PyJWT, token hashing, fingerprints
│   ├── db/
│   │   ├── base.py                  # DeclarativeBase, deterministic constraint naming, types
│   │   └── session.py               # Engine builder, UTC session init, transaction scope
│   ├── middleware/
│   │   ├── body_limit.py            # Content-Length & streaming body byte ceiling
│   │   ├── request_context.py       # X-Request-ID binding & latency logging
│   │   └── security_headers.py      # Security & no-store cache headers
│   ├── models/                      # SQLAlchemy ORM models (10 normalized tables)
│   ├── repositories/                # Parameterized data access classes
│   ├── schemas/                     # Request/response Pydantic v2 contracts
│   ├── services/                    # Domain & authorization orchestration
│   └── scripts/
│       ├── seed_catalog.py          # Idempotent initiative & track seeder
│       └── seed_admin.py            # Interactive/env-driven staff user provisioning
├── migrations/
│   ├── env.py
│   ├── script.py.mako
│   └── versions/
│       ├── 0001_initial_schema.py
│       └── 0002_add_triage_and_security_audit.py
└── tests/
    ├── conftest.py
    ├── unit/
    ├── integration/
    └── security/
```

---

## 3. Request Lifecycle & Transaction Boundaries

1. **BodySizeLimitMiddleware** rejects requests exceeding `MAX_REQUEST_BODY_BYTES` (`65536` bytes default) before JSON parsing.
2. **RequestContextMiddleware** attaches a validated or newly generated `X-Request-ID` to `ContextVar`, `request.state`, structured logs, and response headers.
3. **SecurityHeadersMiddleware** injects `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on `/auth/*` and `/admin/*`.
4. **CORSMiddleware** restricts cross-origin access to explicit `CORS_ALLOWED_ORIGINS` (never `*`).
5. **Database Session (`get_db`)** opens a SQLAlchemy session per request, commits automatically on clean return, rolls back on unhandled exceptions, and closes in `finally`. Security audit logs recorded before raising `AuthenticationError` / `AuthorizationError` / `DuplicateSubmissionError` explicitly commit before raising so failed-attempt counters and denial audit trails persist reliably.

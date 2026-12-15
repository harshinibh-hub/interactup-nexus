# InteractUp Nexus — Testing & Quality Assurance Report

**Test Date:** 2026-12-14  
**Backend Runtime:** Python `3.14.6`, FastAPI `0.168.0`, SQLAlchemy `2.0.59`, Alembic `1.20.1`, PyMySQL `1.2.4`, pytest `9.2.0`  
**Database Verified:** Isolated MySQL `8.0.46` (`InnoDB`, `utf8mb4_unicode_ci`, port `3307` in scratch) + isolated SQLite unit/API mode  
**Frontend Runtime:** Vite `8.4.0`, React `19.3.1`, TypeScript `~6.0.3`, Vitest `5.1.2`, Testing Library (`@testing-library/react` `16.3.3`)

---

## 1. Test Coverage Matrix

| Test Category | Scope & Cases | Command | Final Result |
|---|---|---|---|
| **Backend Unit Tests** (`backend/tests/unit/`) | Argon2id hashing, password complexity (`5` parametrized weak cases + valid case), JWT verification/tampering, production config guards, fingerprint normalization, naive MySQL UTC normalization, sliding-window rate limiter, log secret redaction, Pydantic v2 inquiry validation, honeypot, phone format, cohort bounds, mass assignment (`20` tests) | `pytest -v` | **20 / 20 PASSED** |
| **Database & Migration Tests** (`backend/tests/integration/test_database_and_migrations.py`) | Alembic clean `0001 -> 0002 -> downgrade 0001 -> upgrade head`, idempotent catalog seeding (`14` initiatives, `6` tracks), unique constraints, `CASCADE` delete (`users -> refresh_tokens`), MySQL `CHECK` constraints (`cohort_students` 20..200), `RESTRICT` FK integrity (`4` tests) | `TEST_DATABASE_URL=mysql+pymysql://... pytest -v` | **4 / 4 PASSED (MySQL 8.0.46 & SQLite)** |
| **API Integration Tests** (`backend/tests/integration/test_api_inquiries_and_auth.py`) | `/health` & `/api/v1/health` (`200` + `503` degraded without secret leak), catalog filtering, all inquiry types, server-computed `₹500/student/day` immersion estimate, duplicate `409`, invalid slug `422`, missing `404`, pagination/search/status updates, JWT refresh rotation, reuse detection, logout, 5-failure account lockout `423` (`4` tests) | `TEST_DATABASE_URL=mysql+pymysql://... pytest -v` | **4 / 4 PASSED (MySQL 8.0.46 & SQLite)** |
| **Security Regression Tests** (`backend/tests/security/test_security_controls.py`) | Public GET `405` boundary, unauthenticated `401`, invalid/alg-none JWTs `401`, coordinator RBAC escalation denials (`403` on archive, reassign, audit logs + audit trail recording), SQLi payload parameterization, mass assignment `422`, body size limit `413`, sliding-window rate limit `429`, security & `no-store` headers (`6` tests; total suite `34` tests) | `TEST_DATABASE_URL=mysql+pymysql://... pytest -v` | **6 / 6 PASSED (MySQL 8.0.46 & SQLite)** |
| **Frontend Integration & Regression Tests** (`src/test/`) | Client validation before network call, loading disabled state + `reference_code` confirmation, backend `422` field error mapping, network error + Retry flow, catalog offline fallback, prefill event flow, Ecosystem audience filtering, PathwayCompass 3-step quiz, ImmersionEstimator default math & link, RoleSwitcher (`8` tests across 2 files) | `npm run test` | **8 / 8 PASSED** |
| **Full-Stack E2E (MySQL 8.0.46 + FastAPI + Vite Proxy)** | Clean MySQL `8.0.46` DB -> `alembic upgrade head` -> `seed_catalog` -> `seed_admin` -> Uvicorn `8000` + Vite preview `5173` proxy -> `GET /` HTML + `/api/v1/health` + `/api/v1/ecosystem/initiatives` + `POST /api/v1/inquiries` (`IU-2026-TUF23A`) -> **Uvicorn restarted** -> `GET /api/v1/admin/inquiries` (`401` unauth) -> `POST /api/v1/auth/login` -> `GET /api/v1/admin/inquiries/{id}` verified persisted across restart | `run_fullstack_e2e.py` | **PASSED** |
| **Frontend Static Checks & Production Build** | ESLint, TypeScript `tsc -b`, Vite `dist/` bundle | `npm run lint`, `npm run build` | **PASSED (0 errors)** |

---

## 2. Defects Discovered, Root Causes, Fixes & Retests

| # | Failure / Defect Observed | Root Cause | Fix Applied | Retest Result |
|---|---|---|---|---|
| 1 | Baseline `npm run build` & `npm run lint` failed (`TS6133`, `react-hooks/set-state-in-effect`) | Pre-existing unused `index` in `EcosystemConstellation.tsx:172` and synchronous `setState` in `useEffect` in `PathwayCompass.tsx:177` | Removed unused `index`; refactored `PathwayCompass` state restore into lazy `useState` initializer `getInitialPathwayState()` | `npm run lint` & `npm run build` **PASSED** |
| 2 | First pytest run returned `422` on `/api/v1/auth/login` (`5` tests failed) | Test fixture used `@interactup.test`; `email-validator` rejects RFC 2606 `.test` special-use domain in `EmailStr` | Updated test fixtures to `@example.com` | **33 / 34 PASSED** |
| 3 | `test_submit_all_inquiry_types_and_persist_across_admin_retrieval` failed asserting `assigned_to_user_public_id` after `PATCH` | SQLAlchemy identity map kept cached `assigned_to_user=None` on same-session re-query after setting `assigned_to_user_id` | Updated `AdminInquiryService.update_inquiry` to assign `inquiry.assigned_to_user = assignee` and call `self.session.expire(inquiry, ["assigned_to_user", "status_history"])` | **34 / 34 PASSED (SQLite)** |
| 4 | First MySQL `8.0.46` run failed on `0002` revision length (`Data too long for column 'version_num'`) | Alembic `alembic_version.version_num` defaults to `VARCHAR(32)`, whereas `0002_add_triage_and_security_audit` was 34 chars | Shortened revision ID to `0002_triage_and_audit` (21 chars) | Fixed in subsequent MySQL run |
| 5 | First MySQL `8.0.46` run failed on `CHECK` constraint test (`pymysql.err.OperationalError: 3819`) | SQLite maps `CHECK` violations to `IntegrityError`, while MySQL `8.0` error `3819` maps to `OperationalError` in PyMySQL | Updated test expectation to `(IntegrityError, OperationalError)` | **PASSED on MySQL 8.0.46** |
| 6 | Second MySQL `8.0.46` run failed on Alembic `downgrade 0002 -> 0001` (`Cannot drop index 'ix_inquiry_history_inquiry_created': needed in a foreign key constraint`) | InnoDB uses `ix_inquiry_history_inquiry_created` to back the FK on `inquiry_id`, blocking `DROP INDEX` prior to `DROP TABLE` | Removed redundant `op.drop_index(...)` calls immediately preceding `op.drop_table(...)` in `0001` and `0002` downgrades | **34 / 34 PASSED on MySQL 8.0.46** |
| 7 | Full-stack E2E with Vite dev server hit `EPERM: rmdir node_modules\.vite\deps` inside sandbox | Windows sandbox / OneDrive file-locking blocked Vite dependency pre-bundle cache removal | Added `preview.proxy` to `vite.config.ts` and ran E2E verification against compiled production `dist/` via `vite preview` | **Full-stack E2E PASSED** |

---

## 3. Untested / Out-of-Scope Areas (Honest Assessment)

- **Host MySQL Port `3306`:** Not tested directly because host MySQL credentials were not available in the workspace (verified instead against an isolated MySQL `8.0.46` instance on port `3307`).
- **Live Browser Headless DOM Automation (Playwright/Cypress):** Frontend integration tests ran under Vitest + `jsdom` (with mocked `fetch`), and end-to-end Vite proxy -> FastAPI -> MySQL persistence ran via HTTPX against live processes (`vite preview` + `uvicorn` + `mysqld`). Full real-browser rendering automation was not added to keep dependencies lean.
- **Multi-Worker Concurrency:** Rate limiter is in-memory and was tested single-process; multi-worker race conditions under load were not load-tested.

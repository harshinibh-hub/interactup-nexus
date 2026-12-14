# InteractUp Nexus — REST API Documentation

**Base Prefix:** `/api/v1` (plus root `/health` probe)  
**Interactive Docs (Development):** `/docs` (Swagger UI), `/redoc`, `/api/v1/openapi.json` (disabled when `ENABLE_OPENAPI_DOCS=false`)  
**Error Envelope:** All errors follow a uniform structure without stack traces or SQL exposure:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please review the highlighted fields and try again.",
    "request_id": "2c414990-dbd8-44d2-ba94-86e2baf51c4d",
    "details": [{ "field": "email", "message": "value is not a valid email address" }]
  }
}
```

---

## 1. Health Check

### `GET /health` & `GET /api/v1/health`
- **Auth:** Public
- **200 OK:**
```json
{
  "status": "ok",
  "service": "InteractUp Nexus API",
  "environment": "development",
  "database": "connected",
  "timestamp_utc": "2026-12-14T08:30:00Z"
}
```
- **503 Service Unavailable:** Returned when MySQL connectivity check (`SELECT 1`) fails (`status: "degraded", database: "unavailable"`).

---

## 2. Public Reference Catalog

### `GET /api/v1/ecosystem/initiatives`
- **Auth:** Public
- **Query Parameters:** `audience` (`student|college|brand|professional|founder`), `pillar` (`string`)
- **200 OK:**
```json
{
  "pillars": ["Soft Skills & Stage", "Hard Skills & Careers", "Execution & Startups", "Wellness & Global"],
  "total_initiatives": 14,
  "initiatives": [
    {
      "slug": "core-community",
      "name": "Core Student Community",
      "pillar": "Soft Skills & Stage",
      "description": "A student community centred on communication, participation and peer connection.",
      "access_note": "Requires confirmation",
      "audiences": ["student", "founder"],
      "sort_order": 1
    }
  ]
}
```

### `GET /api/v1/projects/tracks`
- **Auth:** Public
- **200 OK:** Returns active Pan-India Live Projects tracks (`total_tracks`, `tracks`).

---

## 3. Public Inquiry Submission

### `POST /api/v1/inquiries`
- **Auth:** Public (rate-limited via `RATE_LIMIT_INQUIRY_MAX` / `RATE_LIMIT_INQUIRY_WINDOW_SECONDS`; duplicate-protected via SHA-256 fingerprint window).
- **Request Example (Immersion Cohort Inquiry):**
```json
{
  "inquiry_type": "immersion",
  "audience_role": "college",
  "full_name": "Dr. Kavita Rao",
  "email": "kavita.rao@university.edu",
  "phone": "+91 98111 22233",
  "organization_name": "National Institute of Management",
  "city": "Pune",
  "subject": "4-day Delhi Immersion Cohort",
  "message": "Planning an immersion cohort of 60 management students.",
  "source_section": "immersion",
  "consent_accepted": true,
  "immersion_details": {
    "institution_name": "National Institute of Management",
    "cohort_students": 60,
    "programme_days": 4,
    "preferred_start_month": "March 2027"
  }
}
```
- **201 Created Response:**
```json
{
  "public_id": "cebe88c4-3d75-4a84-9078-b5ff02443038",
  "reference_code": "IU-2026-4K9M2P",
  "inquiry_type": "immersion",
  "status": "new",
  "created_at_utc": "2026-12-14T08:31:12Z",
  "indicative_estimate_inr": "120000.00",
  "estimate_disclaimer": "Indicative starting estimate only (₹500/student/day). Final programme scope, inclusions and pricing require confirmation by InteractUp.",
  "message": "Thank you, Dr. Kavita Rao. Your inquiry has been recorded under reference IU-2026-4K9M2P."
}
```
- **Possible Errors:**
  - `413 PAYLOAD_TOO_LARGE` — Request body exceeds `MAX_REQUEST_BODY_BYTES`.
  - `422 VALIDATION_ERROR` — Invalid fields, honeypot filled, missing required context, invalid slug, or mass-assignment attempt.
  - `409 DUPLICATE_SUBMISSION` — Identical inquiry already submitted within duplicate window.
  - `429 RATE_LIMIT_EXCEEDED` — Rate limit hit (`Retry-After` header included).
  - `503 DATABASE_UNAVAILABLE` — MySQL unavailable.

---

## 4. Staff Authentication

### `POST /api/v1/auth/login`
- **Auth:** Public (rate-limited, lockout after failed attempts)
- **Request:** `{"email": "staff@example.com", "password": "..."}`
- **200 OK:** `{"access_token": "...", "refresh_token": "...", "token_type": "bearer", "expires_in_seconds": 900, "user": {...}}`
- **Errors:** `401 AUTHENTICATION_FAILED`, `423 ACCOUNT_LOCKED`, `429 RATE_LIMIT_EXCEEDED`.

### `POST /api/v1/auth/refresh`
- **Auth:** Refresh token rotation (single-use; presenting a revoked token revokes all tokens for the user)
- **Request:** `{"refresh_token": "..."}`
- **200 OK:** New `TokenPairResponse`
- **Errors:** `401 AUTHENTICATION_FAILED`, `429 RATE_LIMIT_EXCEEDED`.

### `POST /api/v1/auth/logout`
- **Auth:** Public with valid/known refresh token
- **Request:** `{"refresh_token": "..."}`
- **204 No Content**

### `GET /api/v1/auth/me`
- **Auth:** `Authorization: Bearer <access_token>` (`admin` or `coordinator`)
- **200 OK:** Authenticated staff profile (`StaffUserResponse`).

---

## 5. Private Operations (Protected Staff Endpoints)

### `GET /api/v1/admin/inquiries`
- **Auth:** Bearer JWT (`admin` or `coordinator`)
- **Query Params:** `status`, `inquiry_type`, `search`, `page` (default `1`), `page_size` (1–100, default `20`), `sort_by` (`created_at_utc|updated_at_utc|status`), `sort_order` (`asc|desc`).
- **200 OK:** Paginated list of inquiry summaries (`items`, `pagination`).
- **Errors:** `401 AUTHENTICATION_FAILED`, `422 VALIDATION_ERROR`.

### `GET /api/v1/admin/inquiries/{public_id}`
- **Auth:** Bearer JWT (`admin` or `coordinator`)
- **200 OK:** Full `AdminInquiryDetailResponse` including `immersion_detail`, `project_detail`, and `status_history`.
- **Errors:** `401`, `404 NOT_FOUND`.

### `PATCH /api/v1/admin/inquiries/{public_id}`
- **Auth:** Bearer JWT (`coordinator` can triage status to `new|in_review|contacted|qualified|closed` and add `internal_note`; **`admin` only** for `status: "archived"` or `assigned_to_user_public_id` changes).
- **Request:** `{"status": "in_review", "assigned_to_user_public_id": "...", "internal_note": "Forwarded to coordination team."}`
- **200 OK:** Updated `AdminInquiryDetailResponse`.
- **Errors:** `401`, `403 FORBIDDEN`, `404 NOT_FOUND`, `422 VALIDATION_ERROR`.

### `GET /api/v1/admin/audit-logs`
- **Auth:** Bearer JWT (**`admin` only**)
- **Query Params:** `event_type`, `outcome` (`success|denied|failure`), `page`, `page_size`.
- **200 OK:** Paginated `SecurityAuditLogResponse` list.
- **Errors:** `401`, `403 FORBIDDEN`.

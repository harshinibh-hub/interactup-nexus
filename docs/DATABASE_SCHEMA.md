# InteractUp Nexus — MySQL 8.x Database Schema

**Engine:** `InnoDB`  
**Character Set / Collation:** `utf8mb4` / `utf8mb4_unicode_ci`  
**Timestamps:** Stored as UTC `DATETIME(6)` (MySQL session initialized with `SET time_zone = '+00:00'`).  
**Primary Keys:** `BIGINT UNSIGNED AUTO_INCREMENT` internal clustered keys paired with `CHAR/VARCHAR(36)` UUID `public_id` columns on externally referenced records (`users`, `inquiries`) to prevent sequential ID enumeration.

---

## 1. Tables Overview

| Table | Purpose | Key Relationships |
|---|---|---|
| `users` | Staff operator accounts (`admin`, `coordinator`) | 1:N `refresh_tokens`, 1:N `inquiries` (assignee), 1:N `inquiry_status_history`, 1:N `security_audit_logs` |
| `refresh_tokens` | SHA-256 hashed opaque refresh tokens for rotation & revocation | N:1 `users` (`ON DELETE CASCADE`) |
| `ecosystem_initiatives` | 14 canonical ecosystem initiatives | 1:N `initiative_audiences`, 1:N `inquiries` |
| `initiative_audiences` | 1NF audience tags per initiative (`student`, `college`, `brand`, `professional`, `founder`) | N:1 `ecosystem_initiatives` (`ON DELETE CASCADE`) |
| `live_project_tracks` | 6 canonical Pan-India Live Project tracks | 1:N `project_inquiry_details` |
| `inquiries` | Supertype table storing all public inquiry submissions | N:1 `ecosystem_initiatives` (`RESTRICT`), N:1 `users` (`SET NULL`), 1:1 `immersion_inquiry_details`, 1:1 `project_inquiry_details`, 1:N `inquiry_status_history` |
| `immersion_inquiry_details` | 1:1 subtype for University Immersion cohort parameters & server-verified estimate | 1:1 `inquiries` (`ON DELETE CASCADE`) |
| `project_inquiry_details` | 1:1 subtype for Live Project / Brand Collaboration specifics | 1:1 `inquiries` (`ON DELETE CASCADE`), N:1 `live_project_tracks` (`RESTRICT`) |
| `inquiry_status_history` | Immutable triage & status change log per inquiry | N:1 `inquiries` (`CASCADE`), N:1 `users` (`SET NULL`) |
| `security_audit_logs` | Append-only operational & security event trail (no secrets/raw PII bodies) | N:1 `users` (`SET NULL`) |

---

## 2. Detailed Column, Constraint & Index Specifications

### `users`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `public_id`: `VARCHAR(36)` NOT NULL `UNIQUE` (`uq_users_public_id`)
- `email`: `VARCHAR(255)` NOT NULL `UNIQUE` (`uq_users_email`)
- `full_name`: `VARCHAR(120)` NOT NULL
- `password_hash`: `VARCHAR(255)` NOT NULL (Argon2id digest)
- `role`: `ENUM('admin', 'coordinator')` NOT NULL
- `is_active`: `BOOLEAN` NOT NULL DEFAULT `1`
- `failed_login_attempts`: `INTEGER` NOT NULL DEFAULT `0`
- `locked_until_utc`: `DATETIME(6)` NULL
- `last_login_at_utc`: `DATETIME(6)` NULL
- `created_at_utc`, `updated_at_utc`: `DATETIME(6)` NOT NULL

### `refresh_tokens`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `user_id`: `BIGINT UNSIGNED` NOT NULL FK -> `users.id` (`ON DELETE CASCADE`)
- `token_hash`: `VARCHAR(64)` NOT NULL `UNIQUE` (`uq_refresh_tokens_token_hash`)
- `expires_at_utc`: `DATETIME(6)` NOT NULL
- `revoked_at_utc`: `DATETIME(6)` NULL
- `user_agent`: `VARCHAR(255)` NULL
- `client_ip_hash`: `VARCHAR(64)` NULL
- `created_at_utc`: `DATETIME(6)` NOT NULL
- **Index:** `ix_refresh_tokens_user_expires` (`user_id`, `expires_at_utc`)

### `ecosystem_initiatives`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `slug`: `VARCHAR(64)` NOT NULL `UNIQUE` (`uq_ecosystem_initiatives_slug`)
- `name`: `VARCHAR(120)` NOT NULL
- `pillar`: `VARCHAR(80)` NOT NULL
- `description`: `TEXT` NOT NULL
- `access_note`: `VARCHAR(120)` NOT NULL
- `is_active`: `BOOLEAN` NOT NULL DEFAULT `1`
- `sort_order`: `INTEGER` NOT NULL DEFAULT `0`
- `created_at_utc`, `updated_at_utc`: `DATETIME(6)` NOT NULL
- **Index:** `ix_ecosystem_initiatives_pillar_sort` (`pillar`, `sort_order`)

### `initiative_audiences`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `initiative_id`: `BIGINT UNSIGNED` NOT NULL FK -> `ecosystem_initiatives.id` (`ON DELETE CASCADE`)
- `audience`: `ENUM('student', 'college', 'brand', 'professional', 'founder')` NOT NULL
- **Unique:** `uq_initiative_audience` (`initiative_id`, `audience`)
- **Index:** `ix_initiative_audiences_audience` (`audience`)

### `live_project_tracks`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `slug`: `VARCHAR(64)` NOT NULL `UNIQUE` (`uq_live_project_tracks_slug`)
- `category_tag`: `VARCHAR(40)` NOT NULL
- `title`: `VARCHAR(140)` NOT NULL
- `summary`: `VARCHAR(280)` NOT NULL
- `detail_description`: `TEXT` NOT NULL
- `is_featured`: `BOOLEAN` NOT NULL DEFAULT `0`
- `is_active`: `BOOLEAN` NOT NULL DEFAULT `1`
- `sort_order`: `INTEGER` NOT NULL DEFAULT `0`
- `created_at_utc`, `updated_at_utc`: `DATETIME(6)` NOT NULL
- **Index:** `ix_live_project_tracks_sort` (`sort_order`)

### `inquiries`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `public_id`: `VARCHAR(36)` NOT NULL `UNIQUE` (`uq_inquiries_public_id`)
- `reference_code`: `VARCHAR(24)` NOT NULL `UNIQUE` (`uq_inquiries_reference_code`)
- `inquiry_type`: `ENUM('general', 'initiative', 'brand_collaboration', 'live_project', 'immersion')` NOT NULL
- `audience_role`: `ENUM('student', 'college', 'brand', 'professional', 'founder', 'other')` NOT NULL
- `full_name`: `VARCHAR(120)` NOT NULL
- `email`: `VARCHAR(255)` NOT NULL
- `phone`: `VARCHAR(24)` NULL
- `organization_name`: `VARCHAR(160)` NULL
- `city`: `VARCHAR(100)` NULL
- `subject`: `VARCHAR(180)` NOT NULL
- `message`: `TEXT` NOT NULL
- `initiative_id`: `BIGINT UNSIGNED` NULL FK -> `ecosystem_initiatives.id` (`ON DELETE RESTRICT`)
- `status`: `ENUM('new', 'in_review', 'contacted', 'qualified', 'closed', 'archived')` NOT NULL
- `assigned_to_user_id`: `BIGINT UNSIGNED` NULL FK -> `users.id` (`ON DELETE SET NULL`)
- `source_section`: `VARCHAR(64)` NOT NULL
- `consent_accepted`: `BOOLEAN` NOT NULL DEFAULT `1`
- `submission_fingerprint`: `VARCHAR(64)` NOT NULL (SHA-256 duplicate-prevention key)
- `client_ip_hash`: `VARCHAR(64)` NULL (HMAC-SHA256 privacy-safe IP correlation)
- `created_at_utc`, `updated_at_utc`: `DATETIME(6)` NOT NULL
- **Composite Indexes:**
  - `ix_inquiries_status_created` (`status`, `created_at_utc`)
  - `ix_inquiries_type_created` (`inquiry_type`, `created_at_utc`)
  - `ix_inquiries_email_created` (`email`, `created_at_utc`)
  - `ix_inquiries_fingerprint_created` (`submission_fingerprint`, `created_at_utc`)
  - `ix_inquiries_assigned_status` (`assigned_to_user_id`, `status`)

### `immersion_inquiry_details`
- `inquiry_id`: `BIGINT UNSIGNED` PK, FK -> `inquiries.id` (`ON DELETE CASCADE`)
- `institution_name`: `VARCHAR(160)` NOT NULL
- `cohort_students`: `INTEGER` NOT NULL (`CHECK cohort_students >= 20 AND cohort_students <= 200`)
- `programme_days`: `INTEGER` NOT NULL (`CHECK programme_days >= 2 AND programme_days <= 7`)
- `rate_per_student_day_inr`: `DECIMAL(10, 2)` NOT NULL
- `indicative_estimate_inr`: `DECIMAL(12, 2)` NOT NULL
- `preferred_start_month`: `VARCHAR(32)` NULL

### `project_inquiry_details`
- `inquiry_id`: `BIGINT UNSIGNED` PK, FK -> `inquiries.id` (`ON DELETE CASCADE`)
- `track_id`: `BIGINT UNSIGNED` NULL FK -> `live_project_tracks.id` (`ON DELETE RESTRICT`)
- `organization_type`: `ENUM('brand', 'corporate', 'startup', 'agency', 'institution', 'other')` NOT NULL
- `target_locations`: `VARCHAR(200)` NULL
- `estimated_timeline`: `VARCHAR(120)` NULL

### `inquiry_status_history`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `inquiry_id`: `BIGINT UNSIGNED` NOT NULL FK -> `inquiries.id` (`ON DELETE CASCADE`)
- `changed_by_user_id`: `BIGINT UNSIGNED` NULL FK -> `users.id` (`ON DELETE SET NULL`)
- `previous_status`: `ENUM(...)` NULL
- `new_status`: `ENUM(...)` NOT NULL
- `internal_note`: `TEXT` NULL
- `created_at_utc`: `DATETIME(6)` NOT NULL
- **Index:** `ix_inquiry_history_inquiry_created` (`inquiry_id`, `created_at_utc`)

### `security_audit_logs`
- `id`: `BIGINT UNSIGNED` PK `AUTO_INCREMENT`
- `actor_user_id`: `BIGINT UNSIGNED` NULL FK -> `users.id` (`ON DELETE SET NULL`)
- `event_type`: `VARCHAR(64)` NOT NULL
- `resource_type`: `VARCHAR(64)` NULL
- `resource_public_id`: `VARCHAR(64)` NULL
- `request_id`: `VARCHAR(64)` NULL
- `client_ip_hash`: `VARCHAR(64)` NULL
- `outcome`: `ENUM('success', 'denied', 'failure')` NOT NULL
- `detail`: `VARCHAR(255)` NULL
- `created_at_utc`: `DATETIME(6)` NOT NULL
- **Index:** `ix_security_audit_event_created` (`event_type`, `created_at_utc`)

---

## 3. Alembic Migration History

1. `0001_initial_schema` — Creates `users`, `refresh_tokens`, `ecosystem_initiatives`, `initiative_audiences`, `live_project_tracks`, `inquiries`, `immersion_inquiry_details`, and `project_inquiry_details`.
2. `0002_triage_and_audit` — Adds `assigned_to_user_id` FK & `ix_inquiries_assigned_status` on `inquiries`, and creates `inquiry_status_history` and `security_audit_logs`.

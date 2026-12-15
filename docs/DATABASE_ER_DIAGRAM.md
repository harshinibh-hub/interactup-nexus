# InteractUp Nexus — Database Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ inquiries : "assigned_to"
    users ||--o{ inquiry_status_history : "changes"
    users ||--o{ security_audit_logs : "performs"

    ecosystem_initiatives ||--|{ initiative_audiences : "targets"
    ecosystem_initiatives ||--o{ inquiries : "referenced_by"

    live_project_tracks ||--o{ project_inquiry_details : "selected_for"

    inquiries ||--o| immersion_inquiry_details : "has_immersion_detail"
    inquiries ||--o| project_inquiry_details : "has_project_detail"
    inquiries ||--|{ inquiry_status_history : "logs_transitions"

    users {
        bigint_unsigned id PK
        varchar public_id UK
        varchar email UK
        varchar full_name
        varchar password_hash
        enum role
        boolean is_active
        int failed_login_attempts
        datetime locked_until_utc
        datetime last_login_at_utc
        datetime created_at_utc
        datetime updated_at_utc
    }

    refresh_tokens {
        bigint_unsigned id PK
        bigint_unsigned user_id FK
        varchar token_hash UK
        datetime expires_at_utc
        datetime revoked_at_utc
        varchar user_agent
        varchar client_ip_hash
        datetime created_at_utc
    }

    ecosystem_initiatives {
        bigint_unsigned id PK
        varchar slug UK
        varchar name
        varchar pillar
        text description
        varchar access_note
        boolean is_active
        int sort_order
    }

    initiative_audiences {
        bigint_unsigned id PK
        bigint_unsigned initiative_id FK
        enum audience
    }

    live_project_tracks {
        bigint_unsigned id PK
        varchar slug UK
        varchar category_tag
        varchar title
        varchar summary
        text detail_description
        boolean is_featured
        boolean is_active
        int sort_order
    }

    inquiries {
        bigint_unsigned id PK
        varchar public_id UK
        varchar reference_code UK
        enum inquiry_type
        enum audience_role
        varchar full_name
        varchar email
        varchar phone
        varchar organization_name
        varchar city
        varchar subject
        text message
        bigint_unsigned initiative_id FK
        enum status
        bigint_unsigned assigned_to_user_id FK
        varchar source_section
        boolean consent_accepted
        varchar submission_fingerprint
        varchar client_ip_hash
        datetime created_at_utc
        datetime updated_at_utc
    }

    immersion_inquiry_details {
        bigint_unsigned inquiry_id PK_FK
        varchar institution_name
        int cohort_students
        int programme_days
        decimal rate_per_student_day_inr
        decimal indicative_estimate_inr
        varchar preferred_start_month
    }

    project_inquiry_details {
        bigint_unsigned inquiry_id PK_FK
        bigint_unsigned track_id FK
        enum organization_type
        varchar target_locations
        varchar estimated_timeline
    }

    inquiry_status_history {
        bigint_unsigned id PK
        bigint_unsigned inquiry_id FK
        bigint_unsigned changed_by_user_id FK
        enum previous_status
        enum new_status
        text internal_note
        datetime created_at_utc
    }

    security_audit_logs {
        bigint_unsigned id PK
        bigint_unsigned actor_user_id FK
        varchar event_type
        varchar resource_type
        varchar resource_public_id
        varchar request_id
        varchar client_ip_hash
        enum outcome
        varchar detail
        datetime created_at_utc
    }
```

"""Security regression tests: SQLi, auth/RBAC, privacy boundaries, mass assignment, size & rate limits."""

from fastapi.testclient import TestClient


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_public_endpoints_never_expose_private_inquiries(client: TestClient) -> None:
    # Public GET listing on /api/v1/inquiries must NOT exist
    resp = client.get("/api/v1/inquiries")
    assert resp.status_code == 405

    # Admin endpoints require authentication
    assert client.get("/api/v1/admin/inquiries").status_code == 401
    assert client.get("/api/v1/admin/audit-logs").status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401


def test_invalid_bearer_tokens_rejected(client: TestClient) -> None:
    for bad_header in [
        "Bearer not-a-jwt",
        "Basic dXNlcjpwYXNz",
        "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.",
    ]:
        resp = client.get(
            "/api/v1/admin/inquiries",
            headers={"Authorization": bad_header},
        )
        assert resp.status_code == 401


def test_coordinator_cannot_escalate_privileges_or_read_audit_logs(
    client: TestClient, staff_users: dict
) -> None:
    # Create one inquiry first
    created = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "general",
            "audience_role": "student",
            "full_name": "Priya Nair",
            "email": "priya@example.com",
            "subject": "Community question",
            "message": "How do I participate in weekend sessions?",
            "source_section": "contact",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201
    public_id = created.json()["public_id"]

    coord_token = _login(
        client,
        staff_users["coordinator"]["email"],
        staff_users["coordinator"]["password"],
    )
    coord_headers = {"Authorization": f"Bearer {coord_token}"}

    # Coordinator CANNOT read security audit logs
    audit_denied = client.get("/api/v1/admin/audit-logs", headers=coord_headers)
    assert audit_denied.status_code == 403

    # Coordinator CANNOT archive inquiry
    archive_denied = client.patch(
        f"/api/v1/admin/inquiries/{public_id}",
        headers=coord_headers,
        json={"status": "archived"},
    )
    assert archive_denied.status_code == 403

    # Coordinator CANNOT reassign inquiry
    assign_denied = client.patch(
        f"/api/v1/admin/inquiries/{public_id}",
        headers=coord_headers,
        json={"assigned_to_user_public_id": staff_users["admin"]["public_id"]},
    )
    assert assign_denied.status_code == 403

    # Admin CAN inspect audit logs and confirm denials were recorded
    admin_token = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
    )
    audit_ok = client.get(
        "/api/v1/admin/audit-logs?outcome=denied",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert audit_ok.status_code == 200
    events = {item["event_type"] for item in audit_ok.json()["items"]}
    assert "auth.rbac.denied" in events
    assert "admin.inquiries.archive_denied" in events
    assert "admin.inquiries.assign_denied" in events


def test_sql_injection_payloads_safely_neutralized(
    client: TestClient, staff_users: dict
) -> None:
    sqli_payload = "Test'; DROP TABLE inquiries; --"
    resp = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "general",
            "audience_role": "student",
            "full_name": sqli_payload,
            "email": "safe@example.com",
            "subject": "Normal subject with ' OR 1=1 --",
            "message": "Testing parameterized persistence against SQL injection strings.",
            "source_section": "contact",
            "consent_accepted": True,
        },
    )
    assert resp.status_code == 201

    admin_token = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
    )
    search_sqli = client.get(
        "/api/v1/admin/inquiries",
        params={"search": "' OR '1'='1'; DROP TABLE users; --"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert search_sqli.status_code == 200
    assert search_sqli.json()["pagination"]["total_items"] == 0

    # Verify inquiries table still intact
    all_rows = client.get(
        "/api/v1/admin/inquiries",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert all_rows.status_code == 200
    assert all_rows.json()["pagination"]["total_items"] == 1


def test_mass_assignment_and_oversized_payload_blocked(client: TestClient) -> None:
    mass = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "general",
            "audience_role": "student",
            "full_name": "Attacker",
            "email": "attacker@example.com",
            "subject": "Mass assign test",
            "message": "Trying to inject internal database columns.",
            "status": "qualified",
            "assigned_to_user_id": 1,
            "consent_accepted": True,
        },
    )
    assert mass.status_code == 422

    # Oversized body (> test max_request_body_bytes = 16384)
    huge_message = "A" * 20000
    oversized = client.post(
        "/api/v1/inquiries",
        headers={"Origin": "http://localhost:5173"},
        json={
            "inquiry_type": "general",
            "audience_role": "student",
            "full_name": "Big Payload",
            "email": "big@example.com",
            "subject": "Oversized body",
            "message": huge_message,
            "consent_accepted": True,
        },
    )
    assert oversized.status_code == 413
    assert oversized.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"
    assert oversized.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
    assert oversized.headers.get("X-Content-Type-Options") == "nosniff"
    assert oversized.headers.get("X-Request-ID")


def test_rate_limit_and_security_headers_enforced(
    client: TestClient, staff_users: dict
) -> None:
    # Security headers on auth route
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": staff_users["admin"]["email"], "password": "wrong"},
    )
    assert bad_login.status_code == 401
    assert bad_login.headers.get("X-Content-Type-Options") == "nosniff"
    assert bad_login.headers.get("X-Frame-Options") == "DENY"
    assert bad_login.headers.get("Cache-Control") == "no-store"

    # Exhaust public inquiry rate limit (test_settings sets max=20)
    statuses = []
    for idx in range(21):
        resp = client.post(
            "/api/v1/inquiries",
            json={
                "inquiry_type": "general",
                "audience_role": "student",
                "full_name": f"Rate User {idx}",
                "email": f"rate{idx}@example.com",
                "subject": f"Rate test {idx}",
                "message": f"Checking sliding window rate limit step {idx}.",
                "consent_accepted": True,
            },
        )
        statuses.append(resp.status_code)

    assert statuses[:20] == [201] * 20
    assert statuses[20] == 429

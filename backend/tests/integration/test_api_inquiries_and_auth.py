"""API integration tests for health, catalog, inquiry workflows, auth, and admin triage."""

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _login(client: TestClient, email: str, password: str) -> dict:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200
    return resp.json()


def test_health_and_catalog_endpoints(client: TestClient) -> None:
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert "X-Request-ID" in health.headers

    eco = client.get("/api/v1/ecosystem/initiatives")
    assert eco.status_code == 200
    assert eco.json()["total_initiatives"] == 14

    eco_filtered = client.get("/api/v1/ecosystem/initiatives?audience=college")
    assert eco_filtered.status_code == 200
    slugs = {item["slug"] for item in eco_filtered.json()["initiatives"]}
    assert slugs == {"live-projects", "university-immersion"}

    tracks = client.get("/api/v1/projects/tracks")
    assert tracks.status_code == 200
    assert tracks.json()["total_tracks"] == 6


def test_health_returns_503_when_database_unavailable() -> None:
    bad_settings = Settings(
        app_env="test",
        database_url="mysql+pymysql://baduser:badpass@127.0.0.1:1/nonexistent_db",
        jwt_secret_key="x" * 40,
        ip_hash_pepper="y" * 24,
    )
    bad_app = create_app(bad_settings)
    with TestClient(bad_app) as bad_client:
        resp = bad_client.get("/health")
        assert resp.status_code == 503
        data = resp.json()
        assert data["status"] == "degraded"
        assert data["database"] == "unavailable"
        assert "badpass" not in resp.text
        assert "mysql+pymysql" not in resp.text


def test_submit_all_inquiry_types_and_persist_across_admin_retrieval(
    client: TestClient, staff_users: dict
) -> None:
    # 1. Immersion inquiry computes estimate server-side (60 * 4 * 500 = 120000)
    immersion_resp = client.post(
        "/api/v1/inquiries",
        json={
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
            "consent_accepted": True,
            "immersion_details": {
                "institution_name": "National Institute of Management",
                "cohort_students": 60,
                "programme_days": 4,
                "preferred_start_month": "March 2027",
            },
        },
    )
    assert immersion_resp.status_code == 201
    imm_data = immersion_resp.json()
    assert imm_data["reference_code"].startswith("IU-")
    assert float(imm_data["indicative_estimate_inr"]) == 120000.0
    assert imm_data["status"] == "new"

    # 2. Live Project inquiry
    proj_resp = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "live_project",
            "audience_role": "brand",
            "full_name": "Rohan Sharma",
            "email": "rohan@retailbrand.in",
            "organization_name": "RetailBrand India",
            "subject": "Pan-India Mystery Audit Pilot",
            "message": "Need mystery audits across 35 stores in North India.",
            "source_section": "projects",
            "consent_accepted": True,
            "project_details": {
                "track_slug": "mystery-audit",
                "organization_type": "brand",
                "target_locations": "Delhi NCR, Jaipur",
                "estimated_timeline": "Q1 2027",
            },
        },
    )
    assert proj_resp.status_code == 201

    # 3. Initiative inquiry
    init_resp = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "initiative",
            "audience_role": "student",
            "full_name": "Neha Verma",
            "email": "neha@student.in",
            "subject": "Joining Fluency & Weekend Sessions",
            "message": "Looking to join the next weekend communication practice circle.",
            "initiative_slug": "fluency-sessions",
            "source_section": "ecosystem",
            "consent_accepted": True,
        },
    )
    assert init_resp.status_code == 201

    # Duplicate submission blocked with 409
    dup_resp = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "initiative",
            "audience_role": "student",
            "full_name": "Neha Verma",
            "email": "neha@student.in",
            "subject": "Joining Fluency & Weekend Sessions",
            "message": "Looking to join the next weekend communication practice circle.",
            "initiative_slug": "fluency-sessions",
            "source_section": "ecosystem",
            "consent_accepted": True,
        },
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error"]["code"] == "DUPLICATE_SUBMISSION"

    # Unknown initiative slug returns 422
    bad_init = client.post(
        "/api/v1/inquiries",
        json={
            "inquiry_type": "initiative",
            "audience_role": "student",
            "full_name": "Neha Verma",
            "email": "neha2@student.in",
            "subject": "Unknown initiative",
            "message": "Testing validation for nonexistent initiative slug.",
            "initiative_slug": "does-not-exist",
            "source_section": "ecosystem",
            "consent_accepted": True,
        },
    )
    assert bad_init.status_code == 422

    # Admin login & retrieval
    tokens = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
    )
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    listing = client.get("/api/v1/admin/inquiries?page=1&page_size=10", headers=headers)
    assert listing.status_code == 200
    assert listing.json()["pagination"]["total_items"] == 3

    filtered = client.get(
        "/api/v1/admin/inquiries?inquiry_type=immersion&search=National",
        headers=headers,
    )
    assert filtered.status_code == 200
    assert len(filtered.json()["items"]) == 1

    detail = client.get(
        f"/api/v1/admin/inquiries/{imm_data['public_id']}",
        headers=headers,
    )
    assert detail.status_code == 200
    detail_body = detail.json()
    assert detail_body["immersion_detail"]["cohort_students"] == 60
    assert float(detail_body["immersion_detail"]["indicative_estimate_inr"]) == 120000.0
    assert len(detail_body["status_history"]) == 1

    # Update status & assign
    updated = client.patch(
        f"/api/v1/admin/inquiries/{imm_data['public_id']}",
        headers=headers,
        json={
            "status": "in_review",
            "assigned_to_user_public_id": staff_users["coordinator"]["public_id"],
            "internal_note": "Forwarded to Delhi immersion coordination desk.",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "in_review"
    assert (
        updated.json()["assigned_to_user_public_id"]
        == staff_users["coordinator"]["public_id"]
    )
    assert len(updated.json()["status_history"]) == 2

    # Missing record -> 404
    missing = client.get(
        "/api/v1/admin/inquiries/00000000-0000-0000-0000-000000000000",
        headers=headers,
    )
    assert missing.status_code == 404


def test_auth_refresh_rotation_reuse_revocation_and_lockout(
    client: TestClient, staff_users: dict
) -> None:
    email = staff_users["coordinator"]["email"]
    password = staff_users["coordinator"]["password"]

    tokens = _login(client, email, password)
    access_1 = tokens["access_token"]
    refresh_1 = tokens["refresh_token"]

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access_1}"})
    assert me.status_code == 200
    assert me.json()["email"] == email

    # Rotate refresh token
    rotated = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_1})
    assert rotated.status_code == 200
    refresh_2 = rotated.json()["refresh_token"]
    assert refresh_2 != refresh_1

    # Reusing already-rotated refresh_1 triggers reuse detection and revokes refresh_2
    reuse = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_1})
    assert reuse.status_code == 401

    after_reuse = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": refresh_2}
    )
    assert after_reuse.status_code == 401

    # Login again, then logout
    tokens_2 = _login(client, email, password)
    logout_resp = client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": tokens_2["refresh_token"]},
    )
    assert logout_resp.status_code == 204
    use_after_logout = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens_2["refresh_token"]},
    )
    assert use_after_logout.status_code == 401

    # Lockout after 5 failed attempts
    for _ in range(5):
        bad = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "Wrong!Password#999"},
        )
        assert bad.status_code == 401

    locked = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert locked.status_code == 423
    assert locked.json()["error"]["code"] == "ACCOUNT_LOCKED"

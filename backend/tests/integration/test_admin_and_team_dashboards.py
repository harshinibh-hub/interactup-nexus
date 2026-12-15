"""Integration tests for Admin management CRUD, Staff lifecycle, and Team restricted access."""

from fastapi.testclient import TestClient


def _login(client: TestClient, email: str, password: str) -> dict:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert resp.status_code == 200
    return resp.json()


def _create_inquiry(
    client: TestClient,
    *,
    email: str,
    subject: str,
    inquiry_type: str = "general",
    initiative_slug: str | None = None,
    track_slug: str | None = None,
) -> str:
    payload: dict = {
        "inquiry_type": inquiry_type,
        "audience_role": "brand" if inquiry_type == "live_project" else "student",
        "full_name": "Test Submitter",
        "email": email,
        "subject": subject,
        "message": f"Detailed message for {subject} testing persistence.",
        "source_section": "contact",
        "consent_accepted": True,
    }
    if initiative_slug:
        payload["initiative_slug"] = initiative_slug
    if inquiry_type == "live_project":
        payload["organization_name"] = "Brand Org"
        payload["project_details"] = {
            "track_slug": track_slug or "mystery-audit",
            "organization_type": "brand",
        }
    resp = client.post("/api/v1/inquiries", json=payload)
    assert resp.status_code == 201
    return resp.json()["public_id"]


def test_admin_overview_catalog_crud_and_staff_management(
    client: TestClient, staff_users: dict
) -> None:
    admin_auth = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
    )
    admin_headers = {"Authorization": f"Bearer {admin_auth['access_token']}"}

    # Initial empty overview uses real DB counts
    ov_empty = client.get("/api/v1/admin/overview", headers=admin_headers)
    assert ov_empty.status_code == 200
    assert ov_empty.json()["total_inquiries"] == 0
    assert ov_empty.json()["total_initiatives"] == 14
    assert ov_empty.json()["total_tracks"] == 6
    assert ov_empty.json()["active_staff"] == 2

    # 1. Ecosystem Initiative Create, Edit, Deactivate, Delete guards
    create_init = client.post(
        "/api/v1/admin/initiatives",
        headers=admin_headers,
        json={
            "slug": "campus-fellowship",
            "name": "Campus Fellowship",
            "pillar": "Execution & Startups",
            "description": "Hands-on campus leadership fellowship programme.",
            "access_note": "Application required",
            "audiences": ["student", "college"],
            "is_active": True,
            "sort_order": 20,
        },
    )
    assert create_init.status_code == 201
    assert create_init.json()["slug"] == "campus-fellowship"

    # Reflected in public catalog
    pub_eco = client.get("/api/v1/ecosystem/initiatives")
    assert pub_eco.status_code == 200
    assert any(i["slug"] == "campus-fellowship" for i in pub_eco.json()["initiatives"])

    # Update & deactivate initiative
    upd_init = client.patch(
        "/api/v1/admin/initiatives/campus-fellowship",
        headers=admin_headers,
        json={"is_active": False, "name": "Campus Fellowship v2"},
    )
    assert upd_init.status_code == 200
    assert upd_init.json()["is_active"] is False

    pub_eco_after = client.get("/api/v1/ecosystem/initiatives")
    assert all(i["slug"] != "campus-fellowship" for i in pub_eco_after.json()["initiatives"])

    # Delete unreferenced initiative succeeds; referenced initiative returns 409
    del_ok = client.delete(
        "/api/v1/admin/initiatives/campus-fellowship",
        headers=admin_headers,
    )
    assert del_ok.status_code == 204

    _create_inquiry(
        client,
        email="initref@example.com",
        subject="Initiative reference check",
        inquiry_type="initiative",
        initiative_slug="fluency-sessions",
    )
    del_ref = client.delete(
        "/api/v1/admin/initiatives/fluency-sessions",
        headers=admin_headers,
    )
    assert del_ref.status_code == 409

    # 2. Live Project Tracks CRUD
    create_track = client.post(
        "/api/v1/admin/tracks",
        headers=admin_headers,
        json={
            "slug": "retail-mystery-pilot",
            "category_tag": "PILOT",
            "title": "Retail Mystery Pilot",
            "summary": "Short-cycle store evaluation pilot.",
            "detail_description": "Structured short-cycle store evaluation for emerging retail brands.",
            "is_featured": True,
            "is_active": True,
            "sort_order": 10,
        },
    )
    assert create_track.status_code == 201
    assert create_track.json()["category_tag"] == "PILOT"

    upd_track = client.patch(
        "/api/v1/admin/tracks/retail-mystery-pilot",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert upd_track.status_code == 200
    assert upd_track.json()["is_active"] is False

    del_track = client.delete(
        "/api/v1/admin/tracks/retail-mystery-pilot",
        headers=admin_headers,
    )
    assert del_track.status_code == 204

    # 3. Staff Management: create, password validation, password reset, deactivate, self-protection
    bad_staff = client.post(
        "/api/v1/admin/staff",
        headers=admin_headers,
        json={
            "email": "weakpass@example.com",
            "full_name": "Weak Pass",
            "role": "coordinator",
            "password": "weakpassword",
            "is_active": True,
        },
    )
    assert bad_staff.status_code == 422

    coord2_pass = "TeamTwo!Strong#2026"
    coord2_resp = client.post(
        "/api/v1/admin/staff",
        headers=admin_headers,
        json={
            "email": "team2@example.com",
            "full_name": "Team Member Two",
            "role": "coordinator",
            "password": coord2_pass,
            "is_active": True,
        },
    )
    assert coord2_resp.status_code == 201
    coord2_body = coord2_resp.json()
    assert "password_hash" not in coord2_body

    # Admin cannot deactivate themselves
    self_deact = client.patch(
        f"/api/v1/admin/staff/{staff_users['admin']['public_id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert self_deact.status_code == 409

    # Deactivate team2 -> login fails
    deact = client.patch(
        f"/api/v1/admin/staff/{coord2_body['public_id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    login_deact = client.post(
        "/api/v1/auth/login",
        json={"email": "team2@example.com", "password": coord2_pass},
    )
    assert login_deact.status_code == 401

    # Reactivate + reset password -> new password works
    new_pass = "Reset!Secure#Pass2026"
    react = client.patch(
        f"/api/v1/admin/staff/{coord2_body['public_id']}",
        headers=admin_headers,
        json={"is_active": True, "new_password": new_pass},
    )
    assert react.status_code == 200
    _login(client, "team2@example.com", new_pass)

    # Overview reflects inquiries created
    ov_after = client.get("/api/v1/admin/overview", headers=admin_headers)
    assert ov_after.status_code == 200
    assert ov_after.json()["total_inquiries"] == 1
    assert ov_after.json()["new_inquiries"] == 1


def test_team_dashboard_scoped_strictly_to_assigned_inquiries(
    client: TestClient, staff_users: dict
) -> None:
    admin_auth = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
    )
    admin_headers = {"Authorization": f"Bearer {admin_auth['access_token']}"}

    # Create a second coordinator
    coord2_pass = "CoordTwo!Strong#2026"
    c2 = client.post(
        "/api/v1/admin/staff",
        headers=admin_headers,
        json={
            "email": "coord2@example.com",
            "full_name": "Coordinator Two",
            "role": "coordinator",
            "password": coord2_pass,
            "is_active": True,
        },
    )
    assert c2.status_code == 201
    coord2_id = c2.json()["public_id"]

    # Create 3 inquiries: A assigned to coordinator 1, B assigned to coordinator 2, C unassigned
    inq_a = _create_inquiry(client, email="a@example.com", subject="Assigned to Coord 1")
    inq_b = _create_inquiry(client, email="b@example.com", subject="Assigned to Coord 2")
    inq_c = _create_inquiry(client, email="c@example.com", subject="Unassigned Inquiry")

    assert (
        client.patch(
            f"/api/v1/admin/inquiries/{inq_a}",
            headers=admin_headers,
            json={"assigned_to_user_public_id": staff_users["coordinator"]["public_id"]},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/admin/inquiries/{inq_b}",
            headers=admin_headers,
            json={"assigned_to_user_public_id": coord2_id},
        ).status_code
        == 200
    )

    coord1_auth = _login(
        client,
        staff_users["coordinator"]["email"],
        staff_users["coordinator"]["password"],
    )
    coord1_headers = {"Authorization": f"Bearer {coord1_auth['access_token']}"}

    # Team overview shows ONLY inquiry A
    team_ov = client.get("/api/v1/team/overview", headers=coord1_headers)
    assert team_ov.status_code == 200
    assert team_ov.json()["assigned_total"] == 1
    assert team_ov.json()["assigned_new"] == 1

    # Team list returns ONLY inquiry A
    team_list = client.get("/api/v1/team/inquiries", headers=coord1_headers)
    assert team_list.status_code == 200
    assert team_list.json()["pagination"]["total_items"] == 1
    assert team_list.json()["items"][0]["public_id"] == inq_a

    # Team can read and update own assigned inquiry A
    detail_a = client.get(f"/api/v1/team/inquiries/{inq_a}", headers=coord1_headers)
    assert detail_a.status_code == 200

    upd_a = client.patch(
        f"/api/v1/team/inquiries/{inq_a}",
        headers=coord1_headers,
        json={"status": "in_review", "internal_note": "Reached out to submitter."},
    )
    assert upd_a.status_code == 200
    assert upd_a.json()["status"] == "in_review"
    assert len(upd_a.json()["status_history"]) == 2

    # Team CANNOT archive their assigned inquiry
    arch_a = client.patch(
        f"/api/v1/team/inquiries/{inq_a}",
        headers=coord1_headers,
        json={"status": "archived"},
    )
    assert arch_a.status_code == 403

    # Team CANNOT reassign via mass assignment
    mass_a = client.patch(
        f"/api/v1/team/inquiries/{inq_a}",
        headers=coord1_headers,
        json={"assigned_to_user_public_id": coord2_id},
    )
    assert mass_a.status_code == 422

    # Team CANNOT read or update inquiry B (another member's) or inquiry C (unassigned)
    assert client.get(f"/api/v1/team/inquiries/{inq_b}", headers=coord1_headers).status_code == 403
    assert client.get(f"/api/v1/team/inquiries/{inq_c}", headers=coord1_headers).status_code == 403
    assert (
        client.patch(
            f"/api/v1/team/inquiries/{inq_b}",
            headers=coord1_headers,
            json={"status": "closed"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/team/inquiries/{inq_c}",
            headers=coord1_headers,
            json={"status": "closed"},
        ).status_code
        == 403
    )

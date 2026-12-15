"""Security tests for Admin vs Team RBAC separation, portal login guard, and HttpOnly+CSRF cookies."""

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.scripts import seed_admin


def _login(client: TestClient, email: str, password: str, portal: str | None = None) -> dict:
    payload: dict = {"email": email, "password": password}
    if portal is not None:
        payload["portal"] = portal
    resp = client.post("/api/v1/auth/login", json=payload)
    assert resp.status_code == 200
    return resp.json()


def test_team_member_cannot_login_into_admin_portal_or_call_admin_apis(
    client: TestClient, staff_users: dict
) -> None:
    # Coordinator attempting portal='admin' is rejected with 403 even with valid password
    portal_denied = client.post(
        "/api/v1/auth/login",
        json={
            "email": staff_users["coordinator"]["email"],
            "password": staff_users["coordinator"]["password"],
            "portal": "admin",
        },
    )
    assert portal_denied.status_code == 403

    # Coordinator logging in on team portal still gets 403 on ALL admin-only endpoints
    team_auth = _login(
        client,
        staff_users["coordinator"]["email"],
        staff_users["coordinator"]["password"],
        portal="team",
    )
    headers = {"Authorization": f"Bearer {team_auth['access_token']}"}

    for method, url, payload in [
        ("GET", "/api/v1/admin/overview", None),
        ("GET", "/api/v1/admin/inquiries", None),
        ("GET", "/api/v1/admin/audit-logs", None),
        ("GET", "/api/v1/admin/initiatives", None),
        ("POST", "/api/v1/admin/initiatives", {"slug": "x", "name": "xx", "pillar": "pp", "description": "long enough desc", "audiences": ["student"]}),
        ("GET", "/api/v1/admin/tracks", None),
        ("POST", "/api/v1/admin/tracks", {"slug": "x", "category_tag": "XX", "title": "xx", "summary": "summary ok", "detail_description": "long enough desc"}),
        ("GET", "/api/v1/admin/staff", None),
        ("POST", "/api/v1/admin/staff", {"email": "new@example.com", "full_name": "New", "role": "admin", "password": "Valid!Pass#2026"}),
    ]:
        resp = client.request(method, url, headers=headers, json=payload)
        assert resp.status_code == 403, f"Expected 403 for {method} {url}, got {resp.status_code}"

    # Verify security headers on /api/v1/team endpoints
    team_ov = client.get("/api/v1/team/overview", headers=headers)
    assert team_ov.status_code == 200
    assert team_ov.headers.get("Cache-Control") == "no-store"
    assert team_ov.headers.get("X-Content-Type-Options") == "nosniff"
    assert team_ov.headers.get("X-Frame-Options") == "DENY"


def test_admin_accounts_cannot_access_team_portal_or_team_apis_and_two_admins_authenticate(
    client: TestClient, app, staff_users: dict
) -> None:
    test_settings: Settings = app.state.settings

    # Provision a second independent admin account via seed_admin helper
    admin2_email = "Admin.Two@Example.com"
    admin2_pass = "SecondAdmin!Strong#2026"
    seeded_admin2 = seed_admin.provision_staff_user(
        email=admin2_email,
        full_name="Second Admin",
        role_raw="admin",
        password=admin2_pass,
        settings=test_settings,
    )
    assert seeded_admin2.email == "admin.two@example.com"
    assert seeded_admin2.role.value == "admin"

    # Both Admin 1 and Admin 2 succeed on Admin Portal login and Admin APIs
    for email, password in [
        (staff_users["admin"]["email"], staff_users["admin"]["password"]),
        ("  ADMIN.TWO@example.com ", admin2_pass),
    ]:
        admin_auth = _login(client, email, password, portal="admin")
        admin_headers = {"Authorization": f"Bearer {admin_auth['access_token']}"}
        assert client.get("/api/v1/admin/overview", headers=admin_headers).status_code == 200

        # Admin MUST be denied on Team login (portal='team')
        team_login_denied = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password, "portal": "team"},
        )
        assert team_login_denied.status_code == 403

        # Admin JWT MUST also be denied on ALL Team Portal endpoints (403)
        for method, url, payload in [
            ("GET", "/api/v1/team/overview", None),
            ("GET", "/api/v1/team/inquiries", None),
            ("GET", "/api/v1/team/inquiries/00000000-0000-0000-0000-000000000000", None),
            ("PATCH", "/api/v1/team/inquiries/00000000-0000-0000-0000-000000000000", {"status": "closed"}),
        ]:
            resp = client.request(method, url, headers=admin_headers, json=payload)
            assert resp.status_code == 403, f"Admin should get 403 on {method} {url}, got {resp.status_code}"

    # Inactive account is rejected on both portals
    admin1 = _login(client, staff_users["admin"]["email"], staff_users["admin"]["password"], portal="admin")
    client.patch(
        f"/api/v1/admin/staff/{seeded_admin2.public_id}",
        headers={"Authorization": f"Bearer {admin1['access_token']}"},
        json={"is_active": False},
    )
    for portal in ("admin", "team"):
        inactive_resp = client.post(
            "/api/v1/auth/login",
            json={"email": "admin.two@example.com", "password": admin2_pass, "portal": portal},
        )
        assert inactive_resp.status_code == 401


def test_seed_admin_validation_and_explicit_role_assignment(app, monkeypatch: pytest.MonkeyPatch) -> None:
    test_settings: Settings = app.state.settings

    # Invalid email rejected
    with pytest.raises(ValueError, match="valid email"):
        seed_admin.provision_staff_user(
            email="not-an-email",
            full_name="Invalid Email",
            role_raw="admin",
            password="Valid!Password#2026",
            settings=test_settings,
        )

    # Blank or invalid role rejected (never silently falls back to admin)
    with pytest.raises(ValueError, match="Role"):
        seed_admin.provision_staff_user(
            email="norole@example.com",
            full_name="No Role",
            role_raw="",
            password="Valid!Password#2026",
            settings=test_settings,
        )

    # Duplicate email rejected
    seed_admin.provision_staff_user(
        email="coord.seed@example.com",
        full_name="Seeded Coordinator",
        role_raw="coordinator",
        password="Coord!Password#2026",
        settings=test_settings,
    )
    with pytest.raises(ValueError, match="already exists"):
        seed_admin.provision_staff_user(
            email="COORD.SEED@example.com",
            full_name="Duplicate Coordinator",
            role_raw="coordinator",
            password="Coord!Password#2026",
            settings=test_settings,
        )

    # Interactive main() rejects mismatched password confirmation and blank role
    monkeypatch.setattr(seed_admin, "get_settings", lambda: test_settings)
    inputs = iter(["interactive@example.com", "Interactive User", ""])
    monkeypatch.setattr("builtins.input", lambda _prompt="": next(inputs))
    monkeypatch.delenv("ADMIN_SEED_EMAIL", raising=False)
    monkeypatch.delenv("ADMIN_SEED_NAME", raising=False)
    monkeypatch.delenv("ADMIN_SEED_ROLE", raising=False)
    monkeypatch.delenv("ADMIN_SEED_PASSWORD", raising=False)
    assert seed_admin.main() == 1

    inputs2 = iter(["interactive@example.com", "Interactive User", "coordinator"])
    passwords = iter(["Valid!Password#2026", "Mismatch!Password#2026"])
    monkeypatch.setattr("builtins.input", lambda _prompt="": next(inputs2))
    monkeypatch.setattr(seed_admin.getpass, "getpass", lambda _prompt="": next(passwords))
    assert seed_admin.main() == 1


def test_httponly_cookie_transport_csrf_and_role_demotion_invalidation(
    client: TestClient, staff_users: dict
) -> None:
    # Login in cookie transport mode
    login_resp = client.post(
        "/api/v1/auth/login",
        headers={"X-Auth-Transport": "cookie"},
        json={
            "email": staff_users["admin"]["email"],
            "password": staff_users["admin"]["password"],
            "portal": "admin",
        },
    )
    assert login_resp.status_code == 200
    body = login_resp.json()
    # Refresh token MUST NOT be exposed in JSON payload when cookie mode is active
    assert body["refresh_token"] is None
    assert body["csrf_token"]
    assert "interactup_refresh_token" in client.cookies
    assert "interactup_csrf_token" in client.cookies

    # Refresh without CSRF header is blocked
    csrf_fail = client.post("/api/v1/auth/refresh", headers={"X-Auth-Transport": "cookie"})
    assert csrf_fail.status_code == 403
    assert csrf_fail.json()["error"]["code"] == "CSRF_VALIDATION_FAILED"

    # Refresh with valid CSRF header rotates session cleanly
    csrf_token = body["csrf_token"]
    refresh_ok = client.post(
        "/api/v1/auth/refresh",
        headers={
            "X-Auth-Transport": "cookie",
            "X-CSRF-Token": csrf_token,
        },
    )
    assert refresh_ok.status_code == 200
    assert refresh_ok.json()["refresh_token"] is None
    new_csrf = refresh_ok.json()["csrf_token"]
    assert new_csrf

    # Logout with valid CSRF revokes token and clears cookies
    logout_ok = client.post(
        "/api/v1/auth/logout",
        headers={
            "X-Auth-Transport": "cookie",
            "X-CSRF-Token": new_csrf,
        },
    )
    assert logout_ok.status_code == 204
    after_logout = client.post(
        "/api/v1/auth/refresh",
        headers={
            "X-Auth-Transport": "cookie",
            "X-CSRF-Token": new_csrf,
        },
    )
    assert after_logout.status_code == 401

    # Role demotion immediately invalidates stale JWT
    admin_auth = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
    )
    admin_headers = {"Authorization": f"Bearer {admin_auth['access_token']}"}
    second_admin_resp = client.post(
        "/api/v1/admin/staff",
        headers=admin_headers,
        json={
            "email": "admin2@example.com",
            "full_name": "Second Admin",
            "role": "admin",
            "password": "Second!Admin#2026",
            "is_active": True,
        },
    )
    assert second_admin_resp.status_code == 201
    second_admin_id = second_admin_resp.json()["public_id"]

    second_tokens = _login(client, "admin2@example.com", "Second!Admin#2026")
    stale_headers = {"Authorization": f"Bearer {second_tokens['access_token']}"}
    assert client.get("/api/v1/admin/overview", headers=stale_headers).status_code == 200

    # Primary admin demotes second admin -> coordinator
    demote = client.patch(
        f"/api/v1/admin/staff/{second_admin_id}",
        headers=admin_headers,
        json={"role": "coordinator"},
    )
    assert demote.status_code == 200

    # Stale admin JWT must now be rejected (401)
    assert client.get("/api/v1/admin/overview", headers=stale_headers).status_code == 401


def test_proxy_tls_cookie_flags_and_forwarded_origin_csrf(
    app, client: TestClient, staff_users: dict
) -> None:
    app.state.settings.trust_proxy_headers = True
    proxy_headers = {
        "X-Auth-Transport": "cookie",
        "X-Forwarded-Proto": "https",
        "X-Forwarded-Host": "app.interactup.in",
    }
    login_resp = client.post(
        "/api/v1/auth/login",
        headers=proxy_headers,
        json={
            "email": staff_users["admin"]["email"],
            "password": staff_users["admin"]["password"],
            "portal": "admin",
        },
    )
    assert login_resp.status_code == 200
    set_cookies = login_resp.headers.get_list("set-cookie")
    assert len(set_cookies) == 2
    assert all("Secure" in header for header in set_cookies)

    csrf_token = login_resp.json()["csrf_token"]
    refresh_token = None
    for header in set_cookies:
        if header.startswith("interactup_refresh_token="):
            refresh_token = header.split(";", 1)[0].split("=", 1)[1]
    assert refresh_token

    # Refresh through proxy with proxied Origin matching X-Forwarded-Proto/Host
    client.cookies.set("interactup_refresh_token", refresh_token)
    client.cookies.set("interactup_csrf_token", csrf_token)
    refresh_resp = client.post(
        "/api/v1/auth/refresh",
        headers={
            **proxy_headers,
            "Origin": "https://app.interactup.in",
            "X-CSRF-Token": csrf_token,
        },
    )
    assert refresh_resp.status_code == 200
    assert refresh_resp.json()["csrf_token"]

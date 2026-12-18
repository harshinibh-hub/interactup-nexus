"""Integration, authorization, validation, and failure-handling tests for Announcements API."""

from datetime import datetime, timezone
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.models.announcement import Announcement


def _login(client: TestClient, email: str, password: str, portal: str | None = None) -> str:
    payload: dict = {"email": email, "password": password}
    if portal is not None:
        payload["portal"] = portal
    resp = client.post("/api/v1/auth/login", json=payload)
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_announcement_endpoints_registered_in_openapi(app: FastAPI) -> None:
    schema = app.openapi()
    paths = schema["paths"]
    assert "/api/v1/announcements" in paths
    assert "get" in paths["/api/v1/announcements"]
    assert "/api/v1/admin/announcements" in paths
    assert "post" in paths["/api/v1/admin/announcements"]
    assert "/api/v1/admin/announcements/{announcement_id}" in paths
    assert "delete" in paths["/api/v1/admin/announcements/{announcement_id}"]


def test_public_announcements_empty_list_and_access(client: TestClient) -> None:
    resp = client.get("/api/v1/announcements")
    assert resp.status_code == 200
    assert resp.json() == {"announcements": []}
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"


def test_admin_create_public_retrieve_ordering_and_delete_announcements(
    client: TestClient, db_session, staff_users: dict
) -> None:
    admin_token = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
        portal="admin",
    )
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Seed an older announcement directly to assert newest-first sorting deterministically
    older = Announcement(
        title="Older Cohort Update",
        body="Registration opened last week.",
        published_at_utc=datetime(2026, 12, 10, 9, 0, 0, tzinfo=timezone.utc),
    )
    db_session.add(older)
    db_session.commit()

    # Admin publishes a new multi-line announcement
    create_resp = client.post(
        "/api/v1/admin/announcements",
        headers=admin_headers,
        json={
            "title": "  Orientation Week Live  ",
            "body": "Line one details.\nLine two schedule.",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert set(created.keys()) == {"id", "title", "body", "published_at_utc"}
    assert isinstance(created["id"], str) and len(created["id"]) >= 8
    assert created["title"] == "Orientation Week Live"
    assert created["body"] == "Line one details.\nLine two schedule."
    assert created["published_at_utc"].endswith("Z") or "+00:00" in created["published_at_utc"]

    # Public endpoint requires no auth and returns newest-first with exact frontend shape
    pub_resp = client.get("/api/v1/announcements")
    assert pub_resp.status_code == 200
    items = pub_resp.json()["announcements"]
    assert len(items) == 2
    assert items[0]["id"] == created["id"]
    assert items[0]["title"] == "Orientation Week Live"
    assert items[1]["title"] == "Older Cohort Update"
    for item in items:
        assert set(item.keys()) == {"id", "title", "body", "published_at_utc"}

    # Admin deletes announcement
    del_resp = client.delete(
        f"/api/v1/admin/announcements/{created['id']}",
        headers=admin_headers,
    )
    assert del_resp.status_code == 204
    assert del_resp.content == b""

    # Deleting again returns 404
    missing_resp = client.delete(
        f"/api/v1/admin/announcements/{created['id']}",
        headers=admin_headers,
    )
    assert missing_resp.status_code == 404
    assert missing_resp.json()["error"]["code"] == "NOT_FOUND"

    # Public endpoint reflects deletion
    after_resp = client.get("/api/v1/announcements")
    assert after_resp.status_code == 200
    assert [a["title"] for a in after_resp.json()["announcements"]] == ["Older Cohort Update"]

    # Audit log recorded admin create & delete actions
    audit_resp = client.get("/api/v1/admin/audit-logs", headers=admin_headers)
    assert audit_resp.status_code == 200
    events = {row["event_type"] for row in audit_resp.json()["items"]}
    assert "admin.announcements.created" in events
    assert "admin.announcements.deleted" in events


def test_announcements_validation_and_missing_id(
    client: TestClient, staff_users: dict
) -> None:
    admin_token = _login(
        client,
        staff_users["admin"]["email"],
        staff_users["admin"]["password"],
        portal="admin",
    )
    headers = {"Authorization": f"Bearer {admin_token}"}

    for bad_payload in [
        {"title": "   ", "body": "Valid body"},
        {"title": "Valid title", "body": "\x00  "},
        {"title": "A" * 121, "body": "Valid body"},
        {"title": "Valid title", "body": "B" * 2001},
        {"title": "Valid", "body": "Valid", "extra_field": "nope"},
    ]:
        resp = client.post("/api/v1/admin/announcements", headers=headers, json=bad_payload)
        assert resp.status_code == 422
        assert resp.json()["error"]["code"] == "VALIDATION_ERROR"

    missing = client.delete(
        "/api/v1/admin/announcements/nonexistent-announcement-id",
        headers=headers,
    )
    assert missing.status_code == 404


def test_announcements_auth_and_rbac_enforced(
    client: TestClient, staff_users: dict
) -> None:
    # Unauthenticated access to admin announcement mutations returns 401
    assert (
        client.post(
            "/api/v1/admin/announcements",
            json={"title": "Unauth", "body": "Should fail"},
        ).status_code
        == 401
    )
    assert client.delete("/api/v1/admin/announcements/some-id").status_code == 401

    # Coordinator (non-admin) is denied with 403 and audited
    coord_token = _login(
        client,
        staff_users["coordinator"]["email"],
        staff_users["coordinator"]["password"],
        portal="team",
    )
    coord_headers = {"Authorization": f"Bearer {coord_token}"}

    post_denied = client.post(
        "/api/v1/admin/announcements",
        headers=coord_headers,
        json={"title": "Coord Attempt", "body": "Should be forbidden"},
    )
    assert post_denied.status_code == 403

    del_denied = client.delete(
        "/api/v1/admin/announcements/some-id",
        headers=coord_headers,
    )
    assert del_denied.status_code == 403


def test_announcements_database_error_returns_safe_503(client: TestClient) -> None:
    with patch(
        "app.repositories.announcement_repo.AnnouncementRepository.list_published",
        side_effect=OperationalError("SELECT 1", {}, Exception("sensitive db connection string")),
    ):
        resp = client.get("/api/v1/announcements")

    assert resp.status_code == 503
    body = resp.json()
    assert body["error"]["code"] == "DATABASE_UNAVAILABLE"
    assert "sensitive db connection string" not in resp.text
    assert "SELECT 1" not in resp.text

"""Centralized role-to-permission definitions for Admin and Team (Coordinator) RBAC."""

from app.models.user import UserRole


class Permission:
    VIEW_ADMIN_OVERVIEW = "admin:overview:read"
    VIEW_ALL_INQUIRIES = "inquiries:all:read"
    ASSIGN_INQUIRY = "inquiries:assign"
    ARCHIVE_INQUIRY = "inquiries:archive"
    VIEW_ASSIGNED_INQUIRIES = "inquiries:assigned:read"
    UPDATE_ASSIGNED_INQUIRY_STATUS = "inquiries:assigned:update_status"
    ADD_INTERNAL_NOTES = "inquiries:assigned:add_note"
    MANAGE_INITIATIVES = "initiatives:manage"
    MANAGE_TRACKS = "tracks:manage"
    MANAGE_STAFF = "staff:manage"
    VIEW_AUDIT_LOGS = "audit_logs:read"
    VIEW_TEAM_OVERVIEW = "team:overview:read"


ROLE_PERMISSIONS: dict[UserRole, tuple[str, ...]] = {
    UserRole.ADMIN: (
        Permission.VIEW_ADMIN_OVERVIEW,
        Permission.VIEW_ALL_INQUIRIES,
        Permission.ASSIGN_INQUIRY,
        Permission.ARCHIVE_INQUIRY,
        Permission.VIEW_ASSIGNED_INQUIRIES,
        Permission.UPDATE_ASSIGNED_INQUIRY_STATUS,
        Permission.ADD_INTERNAL_NOTES,
        Permission.MANAGE_INITIATIVES,
        Permission.MANAGE_TRACKS,
        Permission.MANAGE_STAFF,
        Permission.VIEW_AUDIT_LOGS,
    ),
    UserRole.COORDINATOR: (
        Permission.VIEW_TEAM_OVERVIEW,
        Permission.VIEW_ASSIGNED_INQUIRIES,
        Permission.UPDATE_ASSIGNED_INQUIRY_STATUS,
        Permission.ADD_INTERNAL_NOTES,
    ),
}


def get_permissions_for_role(role: UserRole) -> list[str]:
    """Return ordered list of granted permission strings for a staff role."""
    return list(ROLE_PERMISSIONS.get(role, ()))


def has_permission(role: UserRole, permission: str) -> bool:
    """Check whether a role grants the given permission."""
    return permission in ROLE_PERMISSIONS.get(role, ())

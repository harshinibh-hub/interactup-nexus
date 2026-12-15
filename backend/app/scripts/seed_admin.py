"""CLI utility to securely provision a staff user without hardcoded passwords."""

import getpass
import os
import sys

from pydantic import EmailStr, TypeAdapter, ValidationError

from app.core.config import Settings, get_settings
from app.core.security import hash_password, validate_password_strength
from app.db.session import DatabaseManager
from app.models.user import User, UserRole
from app.repositories.user_repo import UserRepository

_EMAIL_ADAPTER = TypeAdapter(EmailStr)


def validate_and_normalize_email(raw_email: str) -> str:
    """Validate email syntax using the same EmailStr rules as LoginRequest."""
    cleaned = raw_email.strip().lower()
    if not cleaned:
        raise ValueError("Email address is required.")
    try:
        validated = _EMAIL_ADAPTER.validate_python(cleaned)
    except ValidationError as exc:
        raise ValueError("Please enter a valid email address.") from exc
    return str(validated).strip().lower()


def provision_staff_user(
    *,
    email: str,
    full_name: str,
    role_raw: str,
    password: str,
    settings: Settings | None = None,
) -> User:
    """Validate inputs, reject duplicates, hash password with Argon2id, and persist user."""
    normalized_email = validate_and_normalize_email(email)
    cleaned_name = full_name.strip()
    if len(cleaned_name) < 2 or len(cleaned_name) > 120:
        raise ValueError("Full name must be between 2 and 120 characters.")

    cleaned_role = role_raw.strip().lower()
    if not cleaned_role:
        raise ValueError("Role is required ('admin' or 'coordinator').")
    try:
        role = UserRole(cleaned_role)
    except ValueError as exc:
        raise ValueError("Role must be either 'admin' or 'coordinator'.") from exc

    validate_password_strength(password)

    resolved_settings = settings or get_settings()
    db_manager = DatabaseManager(resolved_settings)
    try:
        with db_manager.session_scope() as session:
            repo = UserRepository(session)
            if repo.get_by_email(normalized_email) is not None:
                raise ValueError(f"Account already exists for {normalized_email}.")

            user = User(
                email=normalized_email,
                full_name=cleaned_name,
                password_hash=hash_password(password),
                role=role,
                is_active=True,
            )
            repo.create_user(user)
            session.flush()
            return user
    finally:
        db_manager.dispose()


def main() -> int:
    try:
        raw_email = os.getenv("ADMIN_SEED_EMAIL") or input("Staff email: ")
        email = validate_and_normalize_email(raw_email)

        full_name = (os.getenv("ADMIN_SEED_NAME") or input("Full name: ")).strip()
        if len(full_name) < 2 or len(full_name) > 120:
            raise ValueError("Full name must be between 2 and 120 characters.")

        role_raw = os.getenv("ADMIN_SEED_ROLE")
        if role_raw is None:
            role_raw = input("Role (admin/coordinator): ")
        role_raw = role_raw.strip().lower()
        if role_raw not in {r.value for r in UserRole}:
            raise ValueError("Role must be explicitly specified as 'admin' or 'coordinator'.")

        env_password = os.getenv("ADMIN_SEED_PASSWORD")
        if env_password is not None:
            password = env_password
        else:
            password = getpass.getpass(
                "Password (min 12 chars, upper, lower, digit, symbol): "
            )
            confirm_password = getpass.getpass("Confirm password: ")
            if password != confirm_password:
                raise ValueError("Passwords do not match. Please try again.")

        user = provision_staff_user(
            email=email,
            full_name=full_name,
            role_raw=role_raw,
            password=password,
        )
        print(
            f"Created {user.role.value} account ({user.public_id}) for {user.email} "
            f"(active={user.is_active})."
        )
        return 0
    except ValueError as exc:
        print(f"Validation error: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"Failed to provision account: {type(exc).__name__}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

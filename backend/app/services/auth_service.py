"""Authentication, token rotation, lockout, and audit service."""

from datetime import timedelta
from typing import Literal

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import (
    AccountLockedError,
    AuthenticationError,
    AuthorizationError,
)
from app.core.security import (
    create_access_token,
    ensure_utc,
    generate_refresh_token,
    hash_password,
    hash_token,
    utcnow,
    verify_password,
)
from app.models.audit import AuditOutcome
from app.models.user import RefreshToken, User, UserRole
from app.repositories.audit_repo import AuditRepository
from app.repositories.user_repo import UserRepository
from app.schemas.auth import StaffUserResponse, TokenPairResponse

# Constant-work dummy hash used when email does not exist to mitigate timing enumeration.
_DUMMY_PASSWORD_HASH = hash_password("InteractUp!Dummy#Timing$2026")


class AuthService:
    def __init__(self, session: Session, settings: Settings) -> None:
        self.session = session
        self.settings = settings
        self.users = UserRepository(session)
        self.audits = AuditRepository(session)

    def _issue_token_pair(
        self,
        *,
        user: User,
        user_agent: str | None,
        client_ip_hash: str | None,
    ) -> TokenPairResponse:
        now = utcnow()
        access_token = create_access_token(
            user_public_id=user.public_id,
            role=user.role.value,
            settings=self.settings,
        )
        raw_refresh = generate_refresh_token()
        refresh_record = RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at_utc=now + timedelta(days=self.settings.refresh_token_expire_days),
            user_agent=user_agent[:255] if user_agent else None,
            client_ip_hash=client_ip_hash,
        )
        self.users.create_refresh_token(refresh_record)
        return TokenPairResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            expires_in_seconds=self.settings.access_token_expire_minutes * 60,
            user=StaffUserResponse.from_user(user),
        )

    def login(
        self,
        *,
        email: str,
        password: str,
        portal: Literal["admin", "team"] | None = None,
        request_id: str | None,
        user_agent: str | None,
        client_ip_hash: str | None,
    ) -> TokenPairResponse:
        now = utcnow()
        user = self.users.get_by_email(email)

        if user is None:
            verify_password(password, _DUMMY_PASSWORD_HASH)
            self.audits.record(
                actor_user_id=None,
                event_type="auth.login",
                outcome=AuditOutcome.FAILURE,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Unknown account email.",
            )
            self.session.commit()
            raise AuthenticationError("Invalid email or password.")

        if not user.is_active:
            self.audits.record(
                actor_user_id=user.id,
                event_type="auth.login",
                outcome=AuditOutcome.DENIED,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Inactive staff account.",
            )
            self.session.commit()
            raise AuthenticationError("Invalid email or password.")

        if user.locked_until_utc is not None and ensure_utc(user.locked_until_utc) > now:
            self.audits.record(
                actor_user_id=user.id,
                event_type="auth.login.locked",
                outcome=AuditOutcome.DENIED,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Login attempted while account locked.",
            )
            self.session.commit()
            raise AccountLockedError(
                "Account temporarily locked due to repeated failed sign-in attempts. Please try again later."
            )

        if not verify_password(password, user.password_hash):
            user.failed_login_attempts += 1
            detail = "Invalid password."
            if user.failed_login_attempts >= self.settings.auth_max_failed_attempts:
                user.locked_until_utc = now + timedelta(
                    minutes=self.settings.auth_lockout_minutes
                )
                detail = "Account locked after max failed password attempts."
            self.audits.record(
                actor_user_id=user.id,
                event_type="auth.login",
                outcome=AuditOutcome.FAILURE,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail=detail,
            )
            self.session.commit()
            raise AuthenticationError("Invalid email or password.")

        user.failed_login_attempts = 0
        user.locked_until_utc = None

        if portal == "admin" and user.role != UserRole.ADMIN:
            self.audits.record(
                actor_user_id=user.id,
                event_type="auth.login.portal_denied",
                outcome=AuditOutcome.DENIED,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Non-admin account attempted to authenticate into Admin portal.",
            )
            self.session.commit()
            raise AuthorizationError(
                "Administrator privileges are required to access the Admin portal."
            )

        if portal == "team" and user.role != UserRole.COORDINATOR:
            self.audits.record(
                actor_user_id=user.id,
                event_type="auth.login.portal_denied",
                outcome=AuditOutcome.DENIED,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Non-coordinator account attempted to authenticate into Team portal.",
            )
            self.session.commit()
            raise AuthorizationError(
                "Access to the Team Portal is restricted to team coordinator accounts."
            )

        user.last_login_at_utc = now

        tokens = self._issue_token_pair(
            user=user,
            user_agent=user_agent,
            client_ip_hash=client_ip_hash,
        )
        self.audits.record(
            actor_user_id=user.id,
            event_type="auth.login",
            outcome=AuditOutcome.SUCCESS,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            detail="Staff login succeeded.",
        )
        return tokens

    def refresh(
        self,
        *,
        raw_refresh_token: str,
        request_id: str | None,
        user_agent: str | None,
        client_ip_hash: str | None,
    ) -> TokenPairResponse:
        now = utcnow()
        stored = self.users.get_refresh_token_by_hash(hash_token(raw_refresh_token))
        if stored is None:
            self.audits.record(
                actor_user_id=None,
                event_type="auth.refresh",
                outcome=AuditOutcome.FAILURE,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Unknown refresh token.",
            )
            self.session.commit()
            raise AuthenticationError("Invalid or expired refresh token.")

        if stored.revoked_at_utc is not None:
            # Refresh token reuse detected: revoke all active sessions for this user.
            self.users.revoke_all_user_tokens(stored.user_id, revoked_at=now)
            self.audits.record(
                actor_user_id=stored.user_id,
                event_type="auth.refresh.reuse_detected",
                outcome=AuditOutcome.DENIED,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Revoked refresh token reused; all user tokens revoked.",
            )
            self.session.commit()
            raise AuthenticationError("Refresh token is no longer valid.")

        if ensure_utc(stored.expires_at_utc) <= now:
            stored.revoked_at_utc = now
            self.audits.record(
                actor_user_id=stored.user_id,
                event_type="auth.refresh",
                outcome=AuditOutcome.FAILURE,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Refresh token expired.",
            )
            self.session.commit()
            raise AuthenticationError("Refresh token has expired.")

        user = stored.user
        if not user.is_active or (
            user.locked_until_utc is not None and ensure_utc(user.locked_until_utc) > now
        ):
            stored.revoked_at_utc = now
            self.audits.record(
                actor_user_id=user.id,
                event_type="auth.refresh",
                outcome=AuditOutcome.DENIED,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Account inactive or locked during refresh.",
            )
            self.session.commit()
            raise AuthenticationError("Account is not authorized to refresh sessions.")

        stored.revoked_at_utc = now
        tokens = self._issue_token_pair(
            user=user,
            user_agent=user_agent,
            client_ip_hash=client_ip_hash,
        )
        self.audits.record(
            actor_user_id=user.id,
            event_type="auth.refresh",
            outcome=AuditOutcome.SUCCESS,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            detail="Refresh token rotated.",
        )
        return tokens

    def logout(
        self,
        *,
        raw_refresh_token: str,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> None:
        stored = self.users.get_refresh_token_by_hash(hash_token(raw_refresh_token))
        if stored is not None and stored.revoked_at_utc is None:
            stored.revoked_at_utc = utcnow()
            self.audits.record(
                actor_user_id=stored.user_id,
                event_type="auth.logout",
                outcome=AuditOutcome.SUCCESS,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                detail="Refresh session revoked.",
            )

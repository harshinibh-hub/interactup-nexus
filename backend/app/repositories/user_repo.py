"""Repository for staff users and refresh tokens."""

from datetime import datetime

from sqlalchemy import desc, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.security import utcnow
from app.models.user import RefreshToken, User, UserRole


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class UserRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email.strip().lower())
        return self.session.execute(stmt).scalar_one_or_none()

    def get_by_public_id(self, public_id: str) -> User | None:
        stmt = select(User).where(User.public_id == public_id.strip())
        return self.session.execute(stmt).scalar_one_or_none()

    def list_users(
        self,
        *,
        role: UserRole | None = None,
        is_active: bool | None = None,
        search: str | None = None,
    ) -> list[User]:
        filters = []
        if role is not None:
            filters.append(User.role == role)
        if is_active is not None:
            filters.append(User.is_active.is_(is_active))
        if search:
            escaped = f"%{_escape_like(search.strip())}%"
            filters.append(
                or_(
                    User.email.ilike(escaped, escape="\\"),
                    User.full_name.ilike(escaped, escape="\\"),
                )
            )
        stmt = (
            select(User)
            .where(*filters)
            .order_by(User.role.asc(), desc(User.created_at_utc), User.id.asc())
        )
        return list(self.session.execute(stmt).scalars().all())

    def count_users(self) -> tuple[int, int]:
        total = int(self.session.execute(select(func.count(User.id))).scalar_one())
        active = int(
            self.session.execute(
                select(func.count(User.id)).where(User.is_active.is_(True))
            ).scalar_one()
        )
        return total, active

    def count_active_admins(self) -> int:
        stmt = select(func.count(User.id)).where(
            User.role == UserRole.ADMIN,
            User.is_active.is_(True),
        )
        return int(self.session.execute(stmt).scalar_one())

    def create_user(self, user: User) -> User:
        self.session.add(user)
        self.session.flush()
        return user

    def create_refresh_token(self, token: RefreshToken) -> RefreshToken:
        self.session.add(token)
        self.session.flush()
        return token

    def get_refresh_token_by_hash(self, token_hash: str) -> RefreshToken | None:
        stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        return self.session.execute(stmt).scalar_one_or_none()

    def revoke_all_user_tokens(self, user_id: int, revoked_at: datetime | None = None) -> None:
        ts = revoked_at or utcnow()
        stmt = (
            update(RefreshToken)
            .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at_utc.is_(None))
            .values(revoked_at_utc=ts)
        )
        self.session.execute(stmt)

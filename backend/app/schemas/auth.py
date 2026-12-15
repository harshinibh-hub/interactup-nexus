"""Authentication request and response schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.permissions import get_permissions_for_role
from app.models.user import UserRole


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(..., max_length=255)
    password: str = Field(..., min_length=1, max_length=128)
    portal: Literal["admin", "team"] | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class RefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    refresh_token: str | None = Field(default=None, min_length=20, max_length=256)


class LogoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    refresh_token: str | None = Field(default=None, min_length=20, max_length=256)


class StaffUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    public_id: str
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    last_login_at_utc: datetime | None = None
    permissions: list[str] = Field(default_factory=list)

    @classmethod
    def from_user(cls, user: object) -> "StaffUserResponse":
        base = cls.model_validate(user)
        return base.model_copy(
            update={"permissions": get_permissions_for_role(base.role)}
        )


class TokenPairResponse(BaseModel):
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"
    expires_in_seconds: int
    csrf_token: str | None = None
    user: StaffUserResponse

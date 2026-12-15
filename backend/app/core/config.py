"""Typed application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Central settings for the InteractUp Nexus backend API."""

    model_config = SettingsConfigDict(
        env_file=_BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "InteractUp Nexus API"
    app_env: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    log_level: str = "INFO"

    # Database settings
    database_url: str = Field(
        default="mysql+pymysql://interactup_dev:CHANGE_ME_DEV_PASSWORD@127.0.0.1:3306/interactup_nexus?charset=utf8mb4"
    )
    test_database_url: str | None = None
    db_pool_size: int = Field(default=10, ge=1, le=100)
    db_max_overflow: int = Field(default=20, ge=0, le=100)
    db_pool_recycle_seconds: int = Field(default=1800, ge=60)
    db_echo: bool = False

    # Authentication & security settings
    jwt_secret_key: str = Field(
        default="CHANGE_ME_DEV_ONLY_REPLACE_WITH_64_BYTE_HEX_SECRET_BEFORE_RUNNING"
    )
    jwt_algorithm: Literal["HS256"] = "HS256"
    jwt_issuer: str = "interactup-nexus"
    jwt_audience: str = "interactup-nexus-api"
    access_token_expire_minutes: int = Field(default=15, ge=5, le=120)
    refresh_token_expire_days: int = Field(default=7, ge=1, le=30)
    ip_hash_pepper: str = Field(default="CHANGE_ME_DEV_ONLY_IP_HASH_PEPPER_REPLACE_ME")

    # CORS & cookie deployment behavior
    cors_allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None

    # Request limits & anti-abuse
    max_request_body_bytes: int = Field(default=65536, ge=1024, le=1048576)
    rate_limit_inquiry_max: int = Field(default=8, ge=1, le=1000)
    rate_limit_inquiry_window_seconds: int = Field(default=300, ge=10, le=86400)
    rate_limit_auth_max: int = Field(default=10, ge=1, le=1000)
    rate_limit_auth_window_seconds: int = Field(default=300, ge=10, le=86400)
    inquiry_duplicate_window_minutes: int = Field(default=60, ge=1, le=1440)
    trust_proxy_headers: bool = False

    # Account lockout
    auth_max_failed_attempts: int = Field(default=5, ge=3, le=20)
    auth_lockout_minutes: int = Field(default=15, ge=1, le=1440)

    # OpenAPI visibility
    enable_openapi_docs: bool = True

    # Canonical Immersion estimator pricing constant (matching frontend estimator)
    immersion_rate_per_student_day_inr: int = 500
    immersion_min_students: int = 20
    immersion_max_students: int = 200
    immersion_min_days: int = 2
    immersion_max_days: int = 7

    @field_validator("api_v1_prefix")
    @classmethod
    def normalize_prefix(cls, value: str) -> str:
        cleaned = "/" + value.strip("/")
        return cleaned

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins cleanly."""
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_allowed_origins.split(",")
            if origin.strip()
        ]

    @model_validator(mode="after")
    def validate_security_configuration(self) -> "Settings":
        """Reject unsafe placeholder or wildcard configuration in production."""
        if "*" in self.cors_origins_list:
            raise ValueError("Wildcard '*' CORS origin is not allowed with authenticated endpoints.")

        if self.cookie_domain is not None:
            cleaned_domain = self.cookie_domain.strip()
            self.cookie_domain = cleaned_domain or None

        if self.app_env == "production":
            if self.debug:
                raise ValueError("DEBUG must be false in production.")
            if len(self.jwt_secret_key) < 32 or "CHANGE_ME" in self.jwt_secret_key:
                raise ValueError("JWT_SECRET_KEY must be replaced with a strong >=32 char secret in production.")
            if len(self.ip_hash_pepper) < 16 or "CHANGE_ME" in self.ip_hash_pepper:
                raise ValueError("IP_HASH_PEPPER must be replaced with a secure secret in production.")
            if "CHANGE_ME" in self.database_url:
                raise ValueError("DATABASE_URL contains placeholder credentials in production.")
            if not self.cors_origins_list:
                raise ValueError("CORS_ALLOWED_ORIGINS must specify explicit origins in production.")
            if "enable_openapi_docs" not in self.model_fields_set:
                self.enable_openapi_docs = False

        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()

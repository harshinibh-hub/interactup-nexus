"""Unit tests for security helpers, configuration guards, logging redaction, and rate limiting."""

from datetime import datetime, timedelta, timezone
import pytest

from app.core.config import Settings
from app.core.exceptions import AuthenticationError
from app.core.logging import sanitize_log_data
from app.core.rate_limiter import SlidingWindowRateLimiter
from app.core.security import (
    compute_submission_fingerprint,
    create_access_token,
    decode_access_token,
    ensure_utc,
    hash_password,
    validate_password_strength,
    verify_password,
)


def test_argon2_password_hashing_and_verification() -> None:
    raw = "InteractUp!Secure#2026"
    hashed = hash_password(raw)
    assert hashed != raw
    assert hashed.startswith("$argon2")
    assert verify_password(raw, hashed) is True
    assert verify_password("Wrong!Password#2026", hashed) is False


@pytest.mark.parametrize(
    "weak_password",
    [
        "short",
        "alllowercase123!",
        "ALLUPPERCASE123!",
        "NoDigitsHere!@#",
        "NoSymbols123456",
    ],
)
def test_password_strength_rejects_weak_passwords(weak_password: str) -> None:
    with pytest.raises(ValueError):
        validate_password_strength(weak_password)


def test_password_strength_accepts_compliant_password() -> None:
    validate_password_strength("Valid!Pass#2026")


def test_jwt_create_and_verify_rejects_tampered_secret() -> None:
    settings = Settings(
        app_env="test",
        database_url="sqlite:///:memory:",
        jwt_secret_key="a-very-long-test-jwt-secret-key-minimum-32-chars",
        ip_hash_pepper="test-pepper-1234567890",
    )
    token = create_access_token(
        user_public_id="user-uuid-123",
        role="admin",
        settings=settings,
    )
    claims = decode_access_token(token, settings)
    assert claims["sub"] == "user-uuid-123"
    assert claims["role"] == "admin"
    assert claims["type"] == "access"

    wrong_settings = Settings(
        _env_file=None,
        app_env="test",
        database_url="sqlite:///:memory:",
        jwt_secret_key="b-different-test-jwt-secret-key-minimum-32-chars",
        ip_hash_pepper="test-pepper-1234567890",
    )
    with pytest.raises(AuthenticationError):
        decode_access_token(token, wrong_settings)


def test_production_settings_reject_placeholder_secrets_and_wildcard_cors() -> None:
    with pytest.raises(ValueError):
        Settings(
            _env_file=None,
            app_env="production",
            cors_allowed_origins="*",
            jwt_secret_key="x" * 48,
            ip_hash_pepper="y" * 32,
            database_url="mysql+pymysql://u:p@db.example.com:3306/app",
        )

    with pytest.raises(ValueError):
        Settings(
            _env_file=None,
            app_env="production",
            cors_allowed_origins="https://interactup.in",
            jwt_secret_key="CHANGE_ME_BAD_SECRET_1234567890123456",
            ip_hash_pepper="y" * 32,
            database_url="mysql+pymysql://u:p@db.example.com:3306/app",
        )

    prod_settings = Settings(
        _env_file=None,
        app_env="production",
        cors_allowed_origins="https://interactup.in",
        jwt_secret_key="x" * 48,
        ip_hash_pepper="y" * 32,
        database_url="mysql+pymysql://u:p@db.example.com:3306/app",
        cookie_samesite="none",
        cookie_domain=" .interactup.in ",
    )
    assert prod_settings.enable_openapi_docs is False
    assert prod_settings.cookie_samesite == "none"
    assert prod_settings.cookie_domain == ".interactup.in"


def test_submission_fingerprint_normalizes_whitespace_and_case() -> None:
    fp1 = compute_submission_fingerprint(
        inquiry_type="GENERAL",
        email=" User@Example.com ",
        subject="Hello   World",
        message="Need   more   info\nplease",
    )
    fp2 = compute_submission_fingerprint(
        inquiry_type="general",
        email="user@example.com",
        subject="hello world",
        message="need more info please",
    )
    assert fp1 == fp2


def test_ensure_utc_handles_naive_mysql_datetime() -> None:
    naive = datetime(2026, 12, 14, 8, 0, 0)
    aware = ensure_utc(naive)
    assert aware.tzinfo == timezone.utc
    assert aware > (aware - timedelta(minutes=1))


def test_rate_limiter_enforces_window_and_retry_after() -> None:
    limiter = SlidingWindowRateLimiter()
    first = limiter.check_and_record(
        scope="test", key="ip1", max_requests=2, window_seconds=60
    )
    second = limiter.check_and_record(
        scope="test", key="ip1", max_requests=2, window_seconds=60
    )
    third = limiter.check_and_record(
        scope="test", key="ip1", max_requests=2, window_seconds=60
    )
    other_ip = limiter.check_and_record(
        scope="test", key="ip2", max_requests=2, window_seconds=60
    )

    assert first.allowed is True and first.remaining == 1
    assert second.allowed is True and second.remaining == 0
    assert third.allowed is False and third.retry_after_seconds >= 1
    assert other_ip.allowed is True


def test_sanitize_log_data_redacts_secrets() -> None:
    raw = {
        "email": "user@example.com",
        "password": "my-secret-password",
        "nested": {"access_token": "jwt-value", "database_url": "mysql://..."},
        "status_code": 200,
    }
    cleaned = sanitize_log_data(raw)
    assert cleaned["password"] == "[REDACTED]"
    assert cleaned["nested"]["access_token"] == "[REDACTED]"
    assert cleaned["nested"]["database_url"] == "[REDACTED]"
    assert cleaned["status_code"] == 200

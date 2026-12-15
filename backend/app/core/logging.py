"""Structured logging with request ID context and secret redaction."""

from contextvars import ContextVar
import json
import logging
import re
from typing import Any

_request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")

_SENSITIVE_PATTERN = re.compile(
    r"(password|secret|token|authorization|cookie|database_url|api_key|gemini|x-goog-api-key)",
    re.IGNORECASE,
)


def set_request_id(request_id: str) -> None:
    """Store request ID in async context."""
    _request_id_ctx.set(request_id)


def get_request_id() -> str:
    """Retrieve active request ID from async context."""
    return _request_id_ctx.get()


def sanitize_log_data(data: dict[str, Any]) -> dict[str, Any]:
    """Redact potentially sensitive fields from structured log payloads."""
    sanitized: dict[str, Any] = {}
    for key, value in data.items():
        if _SENSITIVE_PATTERN.search(key):
            sanitized[key] = "[REDACTED]"
        elif isinstance(value, dict):
            sanitized[key] = sanitize_log_data(value)
        else:
            sanitized[key] = value
    return sanitized


class RequestContextFormatter(logging.Formatter):
    """Formats logs cleanly with UTC ISO timestamp and request_id."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "request_id": get_request_id(),
            "message": record.getMessage(),
        }
        extra_fields = getattr(record, "extra_fields", None)
        if isinstance(extra_fields, dict):
            payload["context"] = sanitize_log_data(extra_fields)
        return json.dumps(payload, ensure_ascii=True)


def configure_logging(level: str = "INFO") -> None:
    """Initialize root application logging handler."""
    root = logging.getLogger()
    root.setLevel(level.upper())
    handler = logging.StreamHandler()
    handler.setFormatter(RequestContextFormatter())
    root.handlers = [handler]


def get_logger(name: str) -> logging.Logger:
    """Return module logger."""
    return logging.getLogger(name)

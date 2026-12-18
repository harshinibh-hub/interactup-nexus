"""Pure ASGI request body size limit enforcement middleware."""

from fastapi import status
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.exceptions import error_response


class BodySizeLimitMiddleware:
    """Rejects oversized payloads before handlers parse bodies."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        max_body_bytes: int,
        path_limits: dict[str, int] | None = None,
    ) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes
        self.path_limits = path_limits or {}

    def _limit_for_path(self, path: str) -> int:
        return self.path_limits.get(path, self.max_body_bytes)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        effective_limit = self._limit_for_path(scope.get("path", ""))
        headers = {
            k.decode("latin-1").lower(): v.decode("latin-1")
            for k, v in scope.get("headers", [])
        }
        content_length = headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > effective_limit:
                    response = error_response(
                        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                        code="PAYLOAD_TOO_LARGE",
                        message="Request payload exceeds the maximum allowed size.",
                    )
                    await response(scope, receive, send)
                    return
            except ValueError:
                response = error_response(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    code="INVALID_CONTENT_LENGTH",
                    message="Malformed Content-Length header.",
                )
                await response(scope, receive, send)
                return

        total_bytes = 0

        async def limited_receive() -> Message:
            nonlocal total_bytes
            message = await receive()
            if message["type"] == "http.request":
                body = message.get("body", b"")
                total_bytes += len(body)
                if total_bytes > effective_limit:
                    raise _BodyTooLargeSignal()
            return message

        try:
            await self.app(scope, limited_receive, send)
        except _BodyTooLargeSignal:
            response = error_response(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                code="PAYLOAD_TOO_LARGE",
                message="Request payload exceeds the maximum allowed size.",
            )
            await response(scope, receive, send)


class _BodyTooLargeSignal(Exception):
    pass

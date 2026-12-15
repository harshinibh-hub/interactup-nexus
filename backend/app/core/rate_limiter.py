"""Thread-safe sliding-window rate limiter for public and auth endpoints."""

from collections import defaultdict, deque
from dataclasses import dataclass
import math
from threading import Lock
import time


@dataclass(frozen=True)
class RateLimitResult:
    allowed: bool
    remaining: int
    retry_after_seconds: int


class SlidingWindowRateLimiter:
    """In-memory sliding-window rate limiter keyed by (scope, client_key)."""

    def __init__(self) -> None:
        self._events: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check_and_record(
        self, *, scope: str, key: str, max_requests: int, window_seconds: int
    ) -> RateLimitResult:
        """Evaluate whether a request is allowed and record timestamp if permitted."""
        now = time.monotonic()
        cutoff = now - window_seconds
        bucket_key = (scope, key)

        with self._lock:
            queue = self._events[bucket_key]
            while queue and queue[0] <= cutoff:
                queue.popleft()

            if len(queue) >= max_requests:
                retry_after = max(1, math.ceil(window_seconds - (now - queue[0])))
                return RateLimitResult(
                    allowed=False,
                    remaining=0,
                    retry_after_seconds=retry_after,
                )

            queue.append(now)
            remaining = max(0, max_requests - len(queue))
            return RateLimitResult(
                allowed=True,
                remaining=remaining,
                retry_after_seconds=0,
            )

    def reset(self) -> None:
        """Clear all recorded windows (primarily for isolated tests)."""
        with self._lock:
            self._events.clear()


rate_limiter = SlidingWindowRateLimiter()

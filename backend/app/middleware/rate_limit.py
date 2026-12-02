import time
from collections import defaultdict, deque

from fastapi import status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.config import settings
from app.database.redis_client import cache_backend


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Fixed/sliding window rate limiter using Redis when available, else in-memory."""

    def __init__(self, app, max_requests: int = 180, window_seconds: int = 60) -> None:
        super().__init__(app)
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._memory_buckets: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        if settings.APP_ENV == "test" or request.url.path.startswith("/health"):
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        now = time.time()
        redis_client = cache_backend._get_redis()
        remaining = self.max_requests

        if redis_client is not None:
            try:
                bucket_key = f"rl:{client_ip}:{int(now // self.window_seconds)}"
                count = redis_client.incr(bucket_key)
                if count == 1:
                    redis_client.expire(bucket_key, self.window_seconds)
                remaining = max(0, self.max_requests - int(count))
                if count > self.max_requests:
                    return JSONResponse(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        content={"detail": "Rate limit exceeded. Please retry shortly."},
                    )
            except Exception:
                pass
        else:
            bucket = self._memory_buckets[client_ip]
            cutoff = now - self.window_seconds
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    content={"detail": "Rate limit exceeded. Please retry shortly."},
                )
            bucket.append(now)
            remaining = max(0, self.max_requests - len(bucket))

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.max_requests)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response

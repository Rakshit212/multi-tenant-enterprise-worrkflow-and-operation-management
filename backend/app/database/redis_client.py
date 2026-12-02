import json
import time
from typing import Any, Optional

import redis

from app.core.config import settings
from app.core.logging import logger


class CacheBackend:
    """Redis cache wrapper with automatic in-memory fallback for standalone dev/tests."""

    def __init__(self) -> None:
        self._client: Optional[redis.Redis] = None
        self._memory_store: dict[str, tuple[str, Optional[float]]] = {}
        self._redis_checked = False

    def _get_redis(self) -> Optional[redis.Redis]:
        if not self._redis_checked:
            self._redis_checked = True
            try:
                client = redis.Redis.from_url(
                    settings.REDIS_URL,
                    decode_responses=True,
                    socket_connect_timeout=1,
                    socket_timeout=1,
                )
                client.ping()
                self._client = client
            except Exception as exc:
                logger.info("Redis unavailable (%s); using in-memory fallback cache", exc)
                self._client = None
        return self._client

    def get_json(self, key: str) -> Optional[Any]:
        client = self._get_redis()
        if client is not None:
            try:
                raw = client.get(key)
                return json.loads(raw) if raw else None
            except Exception:
                pass
        entry = self._memory_store.get(key)
        if not entry:
            return None
        raw, expires_at = entry
        if expires_at is not None and time.time() > expires_at:
            self._memory_store.pop(key, None)
            return None
        return json.loads(raw)

    def set_json(self, key: str, value: Any, ttl_seconds: int = 60) -> None:
        raw = json.dumps(value, default=str)
        client = self._get_redis()
        if client is not None:
            try:
                client.setex(key, ttl_seconds, raw)
                return
            except Exception:
                pass
        self._memory_store[key] = (raw, time.time() + ttl_seconds)

    def delete_prefix(self, prefix: str) -> None:
        client = self._get_redis()
        if client is not None:
            try:
                for key in client.scan_iter(f"{prefix}*"):
                    client.delete(key)
                return
            except Exception:
                pass
        for key in list(self._memory_store.keys()):
            if key.startswith(prefix):
                self._memory_store.pop(key, None)


cache_backend = CacheBackend()

"""Giới hạn số lượt gọi theo cửa sổ trượt, giữ trong bộ nhớ của tiến trình.

Đủ cho một bản server. Chạy nhiều bản thì mỗi bản đếm riêng; khi đó chuyển sang Redis.
"""

import time
from collections import deque


class RateLimiter:
    def __init__(self, clock=time.monotonic) -> None:
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._calls = 0

    def _window(self, key: str, window_seconds: float, now: float) -> deque[float]:
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= now - window_seconds:
            hits.popleft()
        return hits

    def blocked(self, key: str, limit: int, window_seconds: float) -> float | None:
        """Chỉ xem, không ghi lượt: trả số giây phải chờ nếu đã đủ `limit` lượt trong cửa sổ."""
        now = self._clock()
        hits = self._window(key, window_seconds, now)
        return max(hits[0] + window_seconds - now, 1.0) if len(hits) >= limit else None

    def hit(self, key: str, limit: int, window_seconds: float) -> float | None:
        """Ghi một lượt. Trả số giây phải chờ nếu đã vượt giới hạn, None nếu được phép."""
        if (retry := self.blocked(key, limit, window_seconds)) is not None:
            return retry
        now = self._clock()
        hits = self._window(key, window_seconds, now)
        hits.append(now)
        self._calls += 1
        if self._calls % 1000 == 0:
            self._prune(now, window_seconds)
        return None

    def _prune(self, now: float, window_seconds: float) -> None:
        # Bỏ các khoá đã lâu không dùng để bộ nhớ không phình mãi.
        stale = [key for key, hits in self._hits.items() if not hits or hits[-1] <= now - max(window_seconds, 86400)]
        for key in stale:
            del self._hits[key]

    def reset(self) -> None:
        self._hits.clear()

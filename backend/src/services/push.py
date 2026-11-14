"""Gửi thông báo đẩy qua Expo Push API (https://docs.expo.dev/push-notifications/sending-notifications/)."""

from dataclasses import dataclass, field
from typing import Any

import httpx

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
MAX_PER_REQUEST = 100


class PushError(Exception):
    def __init__(self, message: str, retryable: bool) -> None:
        super().__init__(message)
        self.retryable = retryable


@dataclass(frozen=True)
class PushMessage:
    to: str
    title: str
    body: str
    data: dict[str, Any] = field(default_factory=dict)
    urgent: bool = False

    def payload(self) -> dict[str, Any]:
        return {
            "to": self.to,
            "title": self.title,
            "body": self.body,
            "data": self.data,
            "sound": "default",
            "priority": "high",
            "channelId": "alerts",
            # time-sensitive: hiện cả khi máy đang bật chế độ Tập trung (iOS).
            "interruptionLevel": "time-sensitive" if self.urgent else "active",
        }


@dataclass(frozen=True)
class PushTicket:
    ok: bool
    error: str | None = None  # ví dụ "DeviceNotRegistered"
    message: str = ""

    @property
    def device_gone(self) -> bool:
        return self.error == "DeviceNotRegistered"


class ExpoPushClient:
    def __init__(self, access_token: str = "", client: httpx.AsyncClient | None = None) -> None:
        self._access_token = access_token
        self._client = client or httpx.AsyncClient(timeout=15)

    async def send(self, messages: list[PushMessage]) -> list[PushTicket]:
        tickets: list[PushTicket] = []
        for start in range(0, len(messages), MAX_PER_REQUEST):
            tickets += await self._send_batch(messages[start : start + MAX_PER_REQUEST])
        return tickets

    async def _send_batch(self, messages: list[PushMessage]) -> list[PushTicket]:
        headers = {"accept": "application/json", "content-type": "application/json"}
        if self._access_token:
            headers["authorization"] = f"Bearer {self._access_token}"
        try:
            response = await self._client.post(EXPO_PUSH_URL, json=[m.payload() for m in messages], headers=headers)
        except httpx.HTTPError as e:
            raise PushError(f"Lỗi mạng khi gửi push: {type(e).__name__}", retryable=True) from None
        if response.status_code == 429 or response.status_code >= 500:
            raise PushError(f"Expo trả HTTP {response.status_code}", retryable=True)
        if response.status_code >= 400:
            raise PushError(f"Expo từ chối: HTTP {response.status_code} {response.text[:200]}", retryable=False)
        data = response.json().get("data", [])
        return [
            PushTicket(ok=True)
            if item.get("status") == "ok"
            else PushTicket(ok=False, error=(item.get("details") or {}).get("error"), message=item.get("message", ""))
            for item in data
        ]

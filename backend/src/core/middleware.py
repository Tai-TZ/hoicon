"""Middleware ASGI: mã request, access log, header bảo mật và giới hạn kích thước body."""

import logging
import re
import time
from uuid import uuid4

from fastapi import HTTPException
from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from src.core.errors import GENERIC_ERROR, client_detail
from src.core.logging import request_id_var

logger = logging.getLogger("src.access")
error_logger = logging.getLogger("src.errors")

_REQUEST_ID = re.compile(r"[A-Za-z0-9\-]{8,64}")
SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "cross-origin-resource-policy": "same-origin",
}
TOO_LARGE = "Dữ liệu gửi lên quá lớn."


class RequestContextMiddleware:
    def __init__(self, app: ASGIApp, max_body_bytes: int, is_dev: bool = False) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes
        self.is_dev = is_dev

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        incoming = headers.get("x-request-id", "")
        request_id = incoming if _REQUEST_ID.fullmatch(incoming) else uuid4().hex
        token = request_id_var.set(request_id)
        started = time.perf_counter()
        status = 500
        started_response = False

        async def send_wrapper(message: Message) -> None:
            nonlocal status
            nonlocal started_response
            if message["type"] == "http.response.start":
                started_response = True
                status = message["status"]
                response_headers = MutableHeaders(scope=message)
                response_headers["x-request-id"] = request_id
                for name, value in SECURITY_HEADERS.items():
                    response_headers.setdefault(name, value)
                # Dữ liệu gia đình: mặc định không cho bộ nhớ đệm trung gian giữ lại.
                response_headers.setdefault("cache-control", "no-store")
            await send(message)

        received = 0

        async def receive_wrapper() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_body_bytes:
                    raise HTTPException(status_code=413, detail=TOO_LARGE)
            return message

        try:
            length = headers.get("content-length")
            if length and length.isdigit() and int(length) > self.max_body_bytes:
                await JSONResponse({"detail": TOO_LARGE}, status_code=413)(scope, receive, send_wrapper)
                return
            await self.app(scope, receive_wrapper, send_wrapper)
        except Exception as error:
            # Lỗi chưa lường trước: log đầy đủ ở server, client chỉ nhận chi tiết khi APP_ENV=development.
            error_logger.exception("Lỗi chưa xử lý ở %s %s", scope["method"], scope["path"])
            if started_response:
                raise
            body = {"detail": client_detail(GENERIC_ERROR, error, self.is_dev)}
            await JSONResponse(body, status_code=500)(scope, receive, send_wrapper)
        finally:
            logger.info(
                "%s %s %s",
                scope["method"],
                scope["path"],
                status,
                extra={
                    "method": scope["method"],
                    "path": scope["path"],
                    "status": status,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                },
            )
            request_id_var.reset(token)

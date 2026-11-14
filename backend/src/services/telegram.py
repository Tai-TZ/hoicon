"""Telegram (tuỳ chọn): mỗi người con nối Telegram của mình bằng mã một lần, nhận cảnh báo và trả lời bằng nút bấm.

Nhận tin bằng long polling (không cần địa chỉ https), nên chỉ được chạy ở MỘT tiến trình
(hai tiến trình cùng gọi getUpdates thì Telegram báo lỗi 409).
"""

import asyncio
import json
import logging
from collections.abc import Callable
from typing import Protocol

import httpx

from src.services.titles import Titles

logger = logging.getLogger(__name__)


def reply_options(t: Titles) -> dict[str, str]:
    # callback_data của Telegram tối đa 64 byte nên chỉ gửi khoá ngắn; nội dung câu tra theo bảng này.
    return {
        "safe": f"{t.Child} ổn, {t.parent} đừng chuyển tiền",
        "call": f"{t.Parent} chờ chút, {t.child} gọi ngay",
        "ok": f"Việc này không sao đâu {t.parent}",
    }


class TelegramBridge(Protocol):
    """Phần chạm vào cơ sở dữ liệu, tách ra để TelegramService không biết gì về SQL."""

    async def link(self, code: str, chat_id: int) -> str | None:
        """Nối chat với người con có mã `code`. Trả tên người con, hoặc None nếu mã sai."""

    async def reply(self, chat_id: int, event_id: str | None, make_text: Callable[[Titles], str]) -> Titles | None:
        """Lưu câu trả lời của người con đã nối `chat_id`. Trả cách xưng hô của gia đình, None nếu không hợp lệ."""


class TelegramService:
    def __init__(
        self, token: str, username: str, bridge: TelegramBridge, client: httpx.AsyncClient | None = None
    ) -> None:
        self._base = f"https://api.telegram.org/bot{token}"
        self.username = username
        self.bridge = bridge
        self._client = client or httpx.AsyncClient(timeout=35)
        self._offset = 0

    def link_url(self, code: str) -> str:
        return f"https://t.me/{self.username}?start={code}"

    async def _call(self, method: str, files: dict | None = None, **payload) -> dict:
        # Không log URL vì có token.
        try:
            if files:
                data = {k: v if isinstance(v, str) else json.dumps(v) for k, v in payload.items()}
                res = await self._client.post(f"{self._base}/{method}", data=data, files=files)
            else:
                res = await self._client.post(f"{self._base}/{method}", json=payload)
        except httpx.HTTPError as e:
            raise RuntimeError(f"Telegram {method} lỗi mạng: {type(e).__name__}") from None
        body = res.json()
        if not body.get("ok"):
            raise RuntimeError(f"Telegram {method} lỗi: {body.get('description')}")
        return body

    async def send_alert(self, chat_id: int, event_id: str, summary: str, image: bytes | None, titles: Titles) -> None:
        keyboard = {
            "inline_keyboard": [
                [{"text": text, "callback_data": f"r:{event_id}:{key}"}] for key, text in reply_options(titles).items()
            ]
        }
        text = (
            f"🚨 Hỏi Con báo: {summary}\n\n"
            f"Bấm một nút để trả lời, máy của {titles.parent} sẽ đọc to. Hoặc gõ một câu bất kỳ."
        )
        if image:
            try:
                files = {"photo": ("anh.jpg", image, "image/jpeg")}
                await self._call(
                    "sendPhoto", files=files, chat_id=str(chat_id), caption=text[:1000], reply_markup=keyboard
                )
                return
            except RuntimeError:
                logger.exception("Gửi ảnh qua Telegram lỗi, gửi chữ thay thế")
        await self._call("sendMessage", chat_id=chat_id, text=text, reply_markup=keyboard)

    async def handle_update(self, update: dict) -> None:
        message = update.get("message")
        if message:
            await self._handle_message(message)
            return
        query = update.get("callback_query")
        if not query:
            return
        chat_id = ((query.get("message") or {}).get("chat") or {}).get("id")
        try:
            _, event_id, key = query.get("data", "").split(":")
        except ValueError:
            return
        titles = await self.bridge.reply(chat_id, event_id, lambda t: reply_options(t)[key])
        if titles is None:
            logger.warning("Bỏ qua nút bấm từ chat chưa nối hoặc cảnh báo không thuộc gia đình")
            await self._safe_call("answerCallbackQuery", callback_query_id=query["id"], text="Không gửi được")
            return
        text = reply_options(titles).get(key, "")
        await self._safe_call("answerCallbackQuery", callback_query_id=query["id"], text=f"Đã gửi cho {titles.parent}")
        await self._safe_call(
            "sendMessage",
            chat_id=chat_id,
            text=f"Đã gửi cho {titles.parent}: “{text}”. Máy {titles.parent} đang đọc to.",
        )

    async def _handle_message(self, message: dict) -> None:
        chat_id = (message.get("chat") or {}).get("id")
        text = (message.get("text") or "").strip()
        if not chat_id or not text:
            return
        if text.startswith("/start"):
            code = text.removeprefix("/start").strip()
            name = await self.bridge.link(code, chat_id) if code.isdigit() else None
            reply = (
                f"Đã nối Telegram cho {name}. Khi bố mẹ gặp chuyện cần chú ý, Hỏi Con sẽ báo ở đây."
                if name
                else "Mã nối không đúng hoặc đã hết hạn. Mở app Hỏi Con, vào Gia đình để lấy mã mới."
            )
            await self._safe_call("sendMessage", chat_id=chat_id, text=reply)
            return
        if text.startswith("/"):
            return
        titles = await self.bridge.reply(chat_id, None, lambda _t: text[:300])
        if titles is not None:
            await self._safe_call("sendMessage", chat_id=chat_id, text=f"Đã gửi cho {titles.parent}, máy sẽ đọc to.")

    async def _safe_call(self, method: str, **payload) -> None:
        try:
            await self._call(method, **payload)
        except Exception:
            logger.exception("Telegram %s lỗi", method)

    async def poll_forever(self) -> None:
        logger.info("Bắt đầu nhận tin từ Telegram")
        # Bỏ các tin cũ còn tồn từ trước khi server chạy, để không đọc lại câu trả lời cũ cho bố mẹ.
        while True:
            try:
                backlog = (await self._call("getUpdates", offset=-1, timeout=0))["result"]
                if backlog:
                    self._offset = backlog[-1]["update_id"] + 1
                break
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.warning("Chưa kết nối được Telegram (%s), thử lại sau 3 giây", e)
                await asyncio.sleep(3)
        while True:
            try:
                data = await self._call(
                    "getUpdates", offset=self._offset, timeout=25, allowed_updates=["callback_query", "message"]
                )
                for update in data["result"]:
                    self._offset = update["update_id"] + 1
                    await self.handle_update(update)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.warning("Chưa nhận được cập nhật từ Telegram (%s), thử lại sau 3 giây", e)
                await asyncio.sleep(3)

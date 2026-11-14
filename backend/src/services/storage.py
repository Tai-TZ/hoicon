"""Lưu ảnh trên đĩa, mã hoá AES-GCM. Lộ ổ đĩa hay bản sao lưu cũng không xem được ảnh đơn thuốc, tin nhắn."""

import asyncio
import re
from pathlib import Path

from src.core.security import Cipher

_KEY = re.compile(r"[a-z0-9][a-z0-9/_\-]{0,150}")


class FileStorage:
    def __init__(self, root: Path, secret: str) -> None:
        self.root = root
        self._cipher = Cipher(secret)

    def _path(self, key: str) -> Path:
        # Khoá do server tự tạo, nhưng vẫn chặn "../" để không bao giờ ghi ra ngoài thư mục lưu trữ.
        if not _KEY.fullmatch(key) or ".." in key:
            raise ValueError("Khoá lưu trữ không hợp lệ")
        return self.root / f"{key}.bin"

    def _put(self, key: str, data: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(self._cipher.encrypt(data))
        tmp.replace(path)

    def _get(self, key: str) -> bytes | None:
        path = self._path(key)
        return self._cipher.decrypt(path.read_bytes()) if path.exists() else None

    def _delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    async def put(self, key: str, data: bytes) -> None:
        await asyncio.to_thread(self._put, key, data)

    async def get(self, key: str) -> bytes | None:
        return await asyncio.to_thread(self._get, key)

    async def delete(self, key: str) -> None:
        await asyncio.to_thread(self._delete, key)


def detect_image_type(data: bytes) -> str | None:
    """Kiểm tra nội dung thật của file, không tin phần mở rộng hay header client gửi."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[4:8] == b"ftyp" and data[8:12] in (b"heic", b"heix", b"mif1", b"msf1"):
        return "image/heic"
    return None

"""Lưu ảnh và âm thanh trên đĩa, mã hoá AES-GCM. Lộ ổ đĩa hay bản sao lưu cũng không xem hay nghe được.

Khoá theo gia đình (`families/<id>/...`) để xoá gia đình là xoá được cả thư mục."""

import asyncio
import re
import shutil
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

    def _delete_prefix(self, prefix: str) -> None:
        folder = self._path(prefix).with_suffix("")
        if folder.is_dir():
            shutil.rmtree(folder)

    async def delete_prefix(self, prefix: str) -> None:
        """Xoá mọi file dưới một tiền tố, ví dụ "families/<id>" khi xoá gia đình."""
        await asyncio.to_thread(self._delete_prefix, prefix)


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


_MP4_BRANDS = (b"M4A ", b"M4B ", b"mp41", b"mp42", b"isom", b"iso2", b"dash", b"MSNV")


def detect_audio_type(data: bytes) -> str | None:
    """Lời nhắn thoại và bản thu giọng: m4a/AAC (expo-audio), wav, mp3, 3gp, ogg, webm."""
    if data[4:8] == b"ftyp":
        brand = data[8:12]
        if brand in _MP4_BRANDS:
            return "audio/mp4"
        if brand.startswith(b"3gp"):
            return "audio/3gpp"
        return None
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "audio/wav"
    if data.startswith(b"ID3"):
        return "audio/mpeg"
    if len(data) > 1 and data[0] == 0xFF:
        if data[1] & 0xF6 == 0xF0:
            return "audio/aac"
        if data[1] & 0xE0 == 0xE0:
            return "audio/mpeg"
    if data.startswith(b"OggS"):
        return "audio/ogg"
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    return None

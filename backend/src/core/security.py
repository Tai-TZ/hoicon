"""Mã đăng nhập của máy, mã ghép máy và mã hoá dữ liệu lưu trên đĩa."""

import base64
import hashlib
import hmac
import os
import secrets
from uuid import uuid4

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PAIRING_CODE_DIGITS = 6


def new_id() -> str:
    return uuid4().hex


def new_device_token() -> str:
    """256 bit ngẫu nhiên. Chỉ trả cho máy một lần; server chỉ giữ bản băm."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    # Token đủ ngẫu nhiên nên SHA-256 là đủ, không cần hàm băm chậm như mật khẩu.
    return hashlib.sha256(token.encode()).hexdigest()


def new_pairing_code() -> str:
    return f"{secrets.randbelow(10**PAIRING_CODE_DIGITS):0{PAIRING_CODE_DIGITS}d}"


def keyed_hash(value: str, secret: str, purpose: str) -> str:
    """HMAC theo khoá server: lộ cơ sở dữ liệu cũng không dò ngược được mã ghép 6 số hay mã gia đình."""
    return hmac.new(f"{purpose}:{secret}".encode(), value.encode(), hashlib.sha256).hexdigest()


class Cipher:
    """AES-256-GCM. Khoá suy ra từ SECRET_KEY nên không cần quản lý thêm một khoá nữa."""

    MAGIC = b"HC1"
    NONCE_BYTES = 12

    def __init__(self, secret: str) -> None:
        self._aes = AESGCM(hashlib.sha256(f"storage:{secret}".encode()).digest())

    def encrypt(self, data: bytes) -> bytes:
        nonce = os.urandom(self.NONCE_BYTES)
        return self.MAGIC + nonce + self._aes.encrypt(nonce, data, self.MAGIC)

    def decrypt(self, blob: bytes) -> bytes:
        if not blob.startswith(self.MAGIC):
            raise ValueError("Không phải dữ liệu đã mã hoá của Hỏi Con")
        start = len(self.MAGIC)
        nonce = blob[start : start + self.NONCE_BYTES]
        return self._aes.decrypt(nonce, blob[start + self.NONCE_BYTES :], self.MAGIC)

    def encrypt_text(self, text: str) -> str:
        """Mã hoá chuỗi để lưu vào cột chữ của cơ sở dữ liệu."""
        return base64.urlsafe_b64encode(self.encrypt(text.encode())).decode()

    def decrypt_text(self, token: str) -> str:
        return self.decrypt(base64.urlsafe_b64decode(token.encode())).decode()

"""Giải mã ảnh và âm thanh base64 do app gửi lên; kiểm tra nội dung thật của file, không tin client."""

import base64
import binascii
from collections.abc import Callable

from src.core.errors import AppError


def decode_base64_media(
    data: str | None, max_bytes: int, detect: Callable[[bytes], str | None], what: str
) -> tuple[bytes, str] | None:
    """Trả (nội dung, media type), None nếu không gửi. Sai thì ném AppError với câu tiếng Việt."""
    if not data:
        return None
    try:
        content = base64.b64decode(data.split(",")[-1], validate=True)
    except (ValueError, binascii.Error):
        raise AppError(422, f"{what} gửi lên bị lỗi, thử lại nhé.") from None
    if len(content) > max_bytes:
        raise AppError(413, f"{what} quá lớn.")
    media_type = detect(content)
    if media_type is None:
        raise AppError(422, f"{what} gửi lên không đọc được, thử lại nhé.")
    return content, media_type

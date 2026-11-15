from dataclasses import dataclass
from typing import Protocol


class VoiceProviderError(Exception):
    """Nhà cung cấp giọng lỗi. Câu báo dùng cho log, không hiện cho người dùng."""


class VoiceMissingError(VoiceProviderError):
    """Nhà cung cấp không còn giọng nhân bản này (ví dụ máy chủ tự host vừa khởi động lại)."""


@dataclass(frozen=True)
class BuiltinVoice:
    id: str
    name: str
    description: str = ""
    gender: str = ""


# Tên giọng nhân bản Hỏi Con đăng ký ở nhà cung cấp. Máy chủ giọng dùng chung một danh sách cho mọi gia đình,
# nên phải lọc các tên này khỏi danh sách giọng có sẵn: không gia đình nào được chọn giọng con nhà khác.
CLONE_PREFIX = "hoicon-"


class SpeechProvider(Protocol):
    name: str

    async def synthesize(self, text: str, voice_id: str | None = None) -> tuple[bytes, str]:
        """Đọc `text` bằng giọng `voice_id` (None: giọng mặc định). Trả (âm thanh, media type)."""

    async def list_voices(self) -> list[BuiltinVoice]:
        """Các giọng có sẵn để chọn (không gồm giọng nhân bản). Nhà cung cấp không hỗ trợ thì trả []."""


class CloneProvider(SpeechProvider, Protocol):
    # True: nhà cung cấp tự giữ giọng, xoá được bản thu mẫu sau khi nhân bản.
    # False: phải giữ bản thu (đã mã hoá) để đăng ký lại giọng khi nhà cung cấp làm mất.
    keeps_voices: bool

    async def create_voice(self, name: str, sample: bytes, media_type: str) -> str:
        """Nhân bản giọng từ bản thu. Trả mã giọng ở nhà cung cấp."""

    async def delete_voice(self, voice_id: str) -> None:
        """Xoá giọng ở nhà cung cấp."""

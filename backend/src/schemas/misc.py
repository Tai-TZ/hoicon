"""Schema nhỏ: câu trả lời của con, kho lừa đảo, giọng đọc, health."""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from src.db.models import Reply
from src.schemas.common import Id


class ReplyRequest(BaseModel):
    event_id: Id | None = None
    text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    # Lời nhắn bằng giọng thật của người con (m4a/AAC từ expo-audio, wav, mp3).
    audio_base64: str | None = Field(default=None, max_length=4_200_000)
    # Lưu thành lời dặn để lần sau Hỏi Con tự trả lời câu tương tự.
    save_as_note: bool = False

    @model_validator(mode="after")
    def _has_content(self) -> "ReplyRequest":
        if not self.text and not self.audio_base64:
            raise ValueError("Cần gõ câu trả lời hoặc thu lời nhắn")
        return self


class ReplyOut(BaseModel):
    id: int = Field(description="Tăng dần; gửi lại id lớn nhất đã nhận ở lần hỏi sau")
    event_id: str | None
    text: str = Field(description="Câu con trả lời, để đọc to trên máy bố mẹ; rỗng nếu chỉ có lời nhắn thoại")
    from_name: str
    has_audio: bool
    audio_url: str | None = Field(description="Đường dẫn tương đối; tải kèm header Authorization")
    note_id: str | None
    at: datetime

    @classmethod
    def of(cls, reply: Reply) -> "ReplyOut":
        return cls(
            id=reply.id,
            event_id=reply.event_id,
            text=reply.text,
            from_name=reply.from_name,
            has_audio=reply.audio_key is not None,
            audio_url=f"/api/v1/replies/{reply.id}/audio" if reply.audio_key else None,
            note_id=reply.note_id,
            at=reply.created_at,
        )


class RepliesOut(BaseModel):
    replies: list[ReplyOut]


class SignOut(BaseModel):
    key: str
    label: str
    description: str


class ScenarioOut(BaseModel):
    key: str
    title: str
    description: str
    advice: str
    examples: list[str]


class PatternsOut(BaseModel):
    signs: list[SignOut]
    scenarios: list[ScenarioOut]


class PracticeOut(BaseModel):
    text: str
    is_scam: bool
    why: str


class LessonOut(BaseModel):
    week: date = Field(description="Thứ Hai của tuần này (giờ Việt Nam)")
    scenario: ScenarioOut
    practice: list[PracticeOut]


class ScamCheckOut(BaseModel):
    kind: Literal["phone", "url", "bank_account", "unknown"]
    value: str
    reports: int = Field(description="Số gia đình khác nhau đã báo")
    last_reported_at: datetime | None
    known: bool


class TtsSource(BaseModel):
    kind: Literal["reply", "note", "event"]
    id: Annotated[str, StringConstraints(max_length=64)]


class TtsRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)] | None = None
    # Đọc nội dung đã lưu (câu trả lời, lời dặn, câu hỏi). Giọng của con chỉ dùng được với nguồn này.
    source: TtsSource | None = None
    voice: Literal["default", "child"] = "default"
    # Nghe thử một giọng có sẵn (id trong GET /voices) thay cho giọng gia đình đang chọn.
    natural_voice: Annotated[str, StringConstraints(max_length=100)] | None = None

    @model_validator(mode="after")
    def _has_content(self) -> "TtsRequest":
        if not self.text and not self.source:
            raise ValueError("Cần câu cần đọc")
        return self


class TtsOut(BaseModel):
    id: str
    url: str
    voice: Literal["default", "child"]
    speaker: str | None = Field(description="Tên người con khi đọc bằng giọng nhân bản")


class BuiltinVoiceOut(BaseModel):
    id: str
    name: str
    description: str
    gender: str


class FamilyVoiceOut(BaseModel):
    member_id: str
    name: str
    status: Literal["none", "pending", "processing", "ready", "failed"]


class VoicesOut(BaseModel):
    natural_enabled: bool
    natural: list[BuiltinVoiceOut]
    clone_enabled: bool
    family: list[FamilyVoiceOut]


class VoiceProfileOut(BaseModel):
    enabled: bool = Field(description="Server có nhà cung cấp nhân bản giọng không")
    status: Literal["none", "pending", "processing", "ready", "failed"]
    provider: str | None
    consented_at: datetime | None
    error: str | None
    updated_at: datetime | None


class VoiceScriptOut(BaseModel):
    consent: str
    passage: str
    min_seconds: int
    max_seconds: int


class VoiceSampleIn(BaseModel):
    sample_base64: str = Field(max_length=14_000_000)
    consent: bool

    @field_validator("consent")
    @classmethod
    def _must_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Cần đồng ý cho dùng giọng của mình")
        return value


class HealthOut(BaseModel):
    status: str
    version: str

"""Schema nhỏ: câu trả lời của con, kho lừa đảo, giọng đọc, health."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from src.db.models import Reply
from src.schemas.common import Id


class ReplyRequest(BaseModel):
    event_id: Id | None = None
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class ReplyOut(BaseModel):
    id: int = Field(description="Tăng dần; gửi lại id lớn nhất đã nhận ở lần hỏi sau")
    event_id: str | None
    text: str = Field(description="Câu con trả lời, để đọc to trên máy bố mẹ")
    from_name: str
    at: datetime

    @classmethod
    def of(cls, reply: Reply) -> "ReplyOut":
        return cls(
            id=reply.id, event_id=reply.event_id, text=reply.text, from_name=reply.from_name, at=reply.created_at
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


class ScamCheckOut(BaseModel):
    kind: Literal["phone", "url", "bank_account", "unknown"]
    value: str
    reports: int = Field(description="Số gia đình khác nhau đã báo")
    last_reported_at: datetime | None
    known: bool


class TtsRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]


class TtsOut(BaseModel):
    id: str


class HealthOut(BaseModel):
    status: str
    version: str

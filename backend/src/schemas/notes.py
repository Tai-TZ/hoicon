from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from src.db.models import FamilyNote
from src.schemas.common import Id

Question = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Answer = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
Audio = Annotated[str | None, Field(default=None, max_length=4_200_000)]


class NoteIn(BaseModel):
    question: Question = Field(description="Điều bố mẹ có thể hỏi, ví dụ 'Thuốc huyết áp uống lúc nào'")
    answer: Answer
    audio_base64: Audio = None
    source_event_id: Id | None = None
    # Viết từ gợi ý "viết lời dặn": các câu của gợi ý đó, để gợi ý không hiện lại.
    hint_event_ids: list[Id] = Field(default_factory=list, max_length=50)


class NoteUpdate(BaseModel):
    question: Question
    answer: Answer
    # Không gửi trường âm thanh nào thì giữ bản thu cũ.
    audio_base64: Audio = None
    remove_audio: bool = False


class NoteOut(BaseModel):
    id: str
    question: str
    answer: str
    has_audio: bool
    audio_url: str | None
    source_event_id: str | None
    created_by: str | None
    use_count: int
    created_at: datetime
    updated_at: datetime

    @classmethod
    def of(cls, note: FamilyNote, names: dict[str, str]) -> "NoteOut":
        return cls(
            id=note.id,
            question=note.question,
            answer=note.answer,
            has_audio=note.audio_key is not None,
            audio_url=f"/api/v1/notes/{note.id}/audio" if note.audio_key else None,
            source_event_id=note.source_event_id,
            created_by=names.get(note.created_by) if note.created_by else None,
            use_count=note.use_count,
            created_at=note.created_at,
            updated_at=note.updated_at,
        )


class NotesOut(BaseModel):
    notes: list[NoteOut]


class NoteHintOut(BaseModel):
    question: str
    count: int
    last_asked_at: datetime
    event_ids: list[str]
    # reply: câu người con đã trả lời trước đó; assistant: câu trợ lý đã trả lời, người con cần xem lại cho đúng.
    draft_answer: str | None
    draft_from: Literal["reply", "assistant"] | None


class NoteHintsOut(BaseModel):
    hints: list[NoteHintOut]


class CloseHintIn(BaseModel):
    event_ids: list[Id] = Field(min_length=1, max_length=50)

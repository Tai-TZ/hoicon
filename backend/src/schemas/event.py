from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from src.db.models import Event
from src.schemas.common import Id
from src.schemas.prescription import PrescriptionOut
from src.services.events import alert_status
from src.services.progress import Progress


class AskRequest(BaseModel):
    text: str | None = Field(default=None, max_length=2000)
    # Ảnh JPEG dạng base64, tối đa khoảng 8 MB sau khi giải mã.
    image_base64: str | None = Field(default=None, max_length=11_500_000)
    thread_id: Id | None = None
    client_request_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_\-]{1,64}$")
    # Chữ máy bố mẹ tự đọc trong ảnh (Apple Vision / ML Kit), để bộ luật xét được ảnh mà không cần AI.
    image_text: str | None = Field(default=None, max_length=4000)


class CallOut(BaseModel):
    name: str
    phone: str


class ChildStepOut(BaseModel):
    name: str
    status: Literal["sending", "quiet", "sent", "failed", "waiting"]
    at: datetime | None = Field(
        description="quiet: lúc sẽ báo (hết giờ yên tĩnh); sent: lúc đã gửi tới máy; waiting: lúc sẽ tới lượt"
    )


class ProgressOut(BaseModel):
    """Thang chuyển tiếp: câu hỏi đang chờ ai. Chỉ có khi lấy một câu (không có trong danh sách)."""

    children: list[ChildStepOut]
    remind_at: datetime | None = Field(description="Đỏ chưa ai xem: lúc Hỏi Con sẽ nhắc lại các con")
    reminded_at: datetime | None
    replied_by: str | None
    replied_at: datetime | None
    claimed_by: str | None = None
    claimed_at: datetime | None = None

    @classmethod
    def of(cls, progress: Progress) -> "ProgressOut":
        return cls(
            children=[ChildStepOut(name=c.name, status=c.status, at=c.at) for c in progress.children],
            remind_at=progress.remind_at,
            reminded_at=progress.reminded_at,
            replied_by=progress.replied_by,
            replied_at=progress.replied_at,
            claimed_by=progress.claimed_by,
            claimed_at=progress.claimed_at,
        )


class EventOut(BaseModel):
    id: str
    kind: Literal["scam", "prescription", "document", "other", "emergency"]
    risk: Literal["red", "yellow", "green"]
    confidence: float
    title: str
    answer: str
    actions: list[str]
    signals: list[str]
    alert_summary: str
    needs_review: bool
    alert_status: Literal["none", "pending", "delivered", "seen", "failed"]
    seen_at: datetime | None
    seen_by: str | None
    # "Tôi nhận việc này": tên người con đã nhận (và mã, để máy người đó hiện nút trả lại).
    claimed_by: str | None = None
    claimed_by_id: str | None = None
    claimed_at: datetime | None = None
    asked_by: str | None
    analyzer: Literal["rules", "llm", "note", "family"]
    note_id: str | None = Field(description="Câu trả lời lấy từ lời con dặn; lời dặn có giọng thật thì phát giọng đó")
    thread_id: str
    created_at: datetime
    question_text: str | None
    image_text: str | None = Field(description="Chữ máy bố mẹ đọc được trong ảnh, có thể sai")
    image_url: str | None = Field(description="Đường dẫn tương đối; tải kèm header Authorization")
    prescription: PrescriptionOut | None
    feedback: Literal["correct", "wrong"] | None
    reported: bool
    content_reported: bool = Field(description="Có người trong nhà báo câu trả lời này sai hoặc không phù hợp")
    helpful: bool | None
    call: CallOut | None = Field(description="Người nên gọi theo câu trả lời (từ danh bạ gia đình)")
    progress: ProgressOut | None = None

    @classmethod
    def of(cls, event: Event, names: dict[str, str], progress: Progress | None = None) -> "EventOut":
        return cls(
            id=event.id,
            kind=event.kind,
            risk=event.risk,
            confidence=event.confidence,
            title=event.title,
            answer=event.answer,
            actions=event.actions,
            signals=event.signals,
            alert_summary=event.alert_summary,
            needs_review=event.needs_review,
            alert_status=alert_status(event),
            seen_at=event.seen_at,
            seen_by=names.get(event.seen_by) if event.seen_by else None,
            claimed_by=names.get(event.claimed_by) if event.claimed_by else None,
            claimed_by_id=event.claimed_by,
            claimed_at=event.claimed_at,
            asked_by=names.get(event.asked_by) if event.asked_by else None,
            analyzer=event.analyzer,
            note_id=event.note_id,
            thread_id=event.thread_id,
            created_at=event.created_at,
            question_text=event.question_text,
            image_text=event.image_text,
            image_url=f"/api/v1/events/{event.id}/image" if event.image_key else None,
            prescription=PrescriptionOut.of(event.prescription) if event.prescription else None,
            feedback=event.feedback,
            reported=event.reported_at is not None,
            content_reported=event.content_reported_at is not None,
            helpful=event.helpful,
            call=CallOut(name=event.call_name or "", phone=event.call_phone) if event.call_phone else None,
            progress=ProgressOut.of(progress) if progress else None,
        )


class EventsPage(BaseModel):
    events: list[EventOut]
    next_cursor: str | None


class HelpfulRequest(BaseModel):
    helpful: bool


class FeedbackRequest(BaseModel):
    verdict: Literal["correct", "wrong"]
    note: str = Field(default="", max_length=300)


class ContentReportRequest(BaseModel):
    reason: Literal["wrong", "harmful", "offensive", "other"]
    note: str = Field(default="", max_length=300)


class ReportRequest(BaseModel):
    text: str | None = Field(default=None, max_length=2000, description="Nội dung tin lừa đảo, khi câu hỏi chỉ có ảnh")
    note: str = Field(default="", max_length=300)


class IndicatorOut(BaseModel):
    kind: Literal["phone", "url", "bank_account"]
    value: str
    reports: int


class ReportOut(BaseModel):
    report_id: str
    indicators: list[IndicatorOut]

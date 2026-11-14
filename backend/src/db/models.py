"""Bảng dữ liệu. Mọi dữ liệu của một gia đình xoá theo gia đình (ON DELETE CASCADE).

Kho lừa đảo cộng đồng (scam_reports, scam_indicators) không trỏ tới gia đình nào, chỉ giữ mã băm,
để gia đình xoá tài khoản thì số lần báo cáo vẫn còn mà không lần ngược được ai đã báo.
"""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.clock import utcnow
from src.core.security import new_id
from src.db.base import Base, UTCDateTime


def _id_column() -> Mapped[str]:
    return mapped_column(String(32), primary_key=True, default=new_id)


def _created_at() -> Mapped[datetime]:
    return mapped_column(UTCDateTime, default=utcnow, nullable=False)


class Family(Base):
    __tablename__ = "families"
    __table_args__ = (
        CheckConstraint("parent_title IN ('mẹ', 'bố', 'ông', 'bà')", name="parent_title"),
        CheckConstraint("child_title IN ('con', 'cháu')", name="child_title"),
    )

    id: Mapped[str] = _id_column()
    parent_title: Mapped[str] = mapped_column(String(8))
    child_title: Mapped[str] = mapped_column(String(8), default="con")
    created_at: Mapped[datetime] = _created_at()

    members: Mapped[list["Member"]] = relationship(
        back_populates="family", order_by="Member.created_at", passive_deletes=True
    )


class Member(Base):
    __tablename__ = "members"
    __table_args__ = (CheckConstraint("role IN ('parent', 'child')", name="role"),)

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(8))
    display_name: Mapped[str] = mapped_column(String(50))
    phone: Mapped[str | None] = mapped_column(String(15))
    telegram_chat_id: Mapped[int | None] = mapped_column(BigInteger, unique=True)
    consented_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = _created_at()

    family: Mapped[Family] = relationship(back_populates="members")
    devices: Mapped[list["Device"]] = relationship(back_populates="member", passive_deletes=True)


class Device(Base):
    """Một máy đã ghép vào gia đình. Đăng nhập bằng token ngẫu nhiên; chỉ lưu bản băm."""

    __tablename__ = "devices"

    id: Mapped[str] = _id_column()
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    platform: Mapped[str] = mapped_column(String(16), default="ios")
    push_token: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = _created_at()
    last_seen_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    member: Mapped[Member] = relationship(back_populates="devices")


class PairingCode(Base):
    """Mã 6 số dùng một lần: ghép máy cho một thành viên, hoặc nối Telegram của một người con."""

    __tablename__ = "pairing_codes"
    __table_args__ = (CheckConstraint("purpose IN ('device', 'telegram')", name="purpose"),)

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"))
    purpose: Mapped[str] = mapped_column(String(16), default="device")
    code_hash: Mapped[str] = mapped_column(String(64), index=True)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = _created_at()


class Event(Base):
    """Một lần hỏi (ảnh hoặc chữ) kèm nhận định."""

    __tablename__ = "events"
    __table_args__ = (
        UniqueConstraint("family_id", "client_request_id"),
        Index("ix_events_family_created", "family_id", "created_at"),
        Index("ix_events_alert_state", "alert_state", "risk"),
        CheckConstraint("risk IN ('red', 'yellow', 'green')", name="risk"),
    )

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    asked_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    thread_id: Mapped[str] = mapped_column(String(32), index=True)
    client_request_id: Mapped[str | None] = mapped_column(String(64))
    kind: Mapped[str] = mapped_column(String(16))
    risk: Mapped[str] = mapped_column(String(8))
    confidence: Mapped[float] = mapped_column(Float)
    title: Mapped[str] = mapped_column(String(200))
    answer: Mapped[str] = mapped_column(Text)
    actions: Mapped[list[str]] = mapped_column(JSON, default=list)
    signals: Mapped[list[str]] = mapped_column(JSON, default=list)
    alert_summary: Mapped[str] = mapped_column(Text, default="")
    needs_review: Mapped[bool] = mapped_column(Boolean, default=False)
    analyzer: Mapped[str] = mapped_column(String(16))
    question_text: Mapped[str | None] = mapped_column(Text)
    image_key: Mapped[str | None] = mapped_column(String(200))
    image_type: Mapped[str | None] = mapped_column(String(32))
    # None: không cần báo; pending: đang gửi; delivered: đã tới ít nhất một máy; failed: không tới được máy nào.
    alert_state: Mapped[str | None] = mapped_column(String(16))
    notified_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    escalated_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    seen_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    seen_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    feedback: Mapped[str | None] = mapped_column(String(16))
    feedback_note: Mapped[str | None] = mapped_column(String(300))
    reported_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = _created_at()

    prescription: Mapped["Prescription | None"] = relationship(back_populates="event", uselist=False, lazy="selectin")


class Reply(Base):
    """Câu con trả lời; máy bố mẹ hiện và đọc to."""

    __tablename__ = "replies"
    __table_args__ = (Index("ix_replies_family_id_id", "family_id", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    event_id: Mapped[str | None] = mapped_column(ForeignKey("events.id", ondelete="SET NULL"))
    member_id: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    from_name: Mapped[str] = mapped_column(String(50))
    text: Mapped[str] = mapped_column(String(300))
    created_at: Mapped[datetime] = _created_at()


class Prescription(Base):
    __tablename__ = "prescriptions"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'confirmed', 'archived')", name="status"),
        CheckConstraint("source IN ('ai', 'manual')", name="source"),
    )

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    event_id: Mapped[str | None] = mapped_column(ForeignKey("events.id", ondelete="SET NULL"))
    created_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(16), default="pending")
    source: Mapped[str] = mapped_column(String(16))
    # Câu hỏi Đúng/Không phải về chỗ đọc chưa chắc: [{"id", "text", "item_index"}]
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = _created_at()
    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    event: Mapped[Event | None] = relationship(back_populates="prescription")
    items: Mapped[list["PrescriptionItem"]] = relationship(
        back_populates="prescription",
        order_by="PrescriptionItem.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )


class PrescriptionItem(Base):
    __tablename__ = "prescription_items"

    id: Mapped[str] = _id_column()
    prescription_id: Mapped[str] = mapped_column(ForeignKey("prescriptions.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    drug: Mapped[str] = mapped_column(String(200))
    dose: Mapped[str] = mapped_column(String(100), default="")
    times: Mapped[list[str]] = mapped_column(JSON, default=list)
    note: Mapped[str] = mapped_column(String(300), default="")
    needs_review: Mapped[bool] = mapped_column(Boolean, default=False)

    prescription: Mapped[Prescription] = relationship(back_populates="items")


class AlertDelivery(Base):
    """Hàng đợi gửi thông báo (outbox): ghi cùng giao dịch với sự kiện, server khởi động lại cũng không mất."""

    __tablename__ = "alert_deliveries"
    __table_args__ = (
        Index("ix_alert_deliveries_due", "status", "next_attempt_at"),
        CheckConstraint("channel IN ('push', 'telegram')", name="channel"),
        CheckConstraint("status IN ('pending', 'sent', 'failed', 'skipped')", name="status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"))
    event_id: Mapped[str | None] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    reply_id: Mapped[int | None] = mapped_column(ForeignKey("replies.id", ondelete="CASCADE"))
    channel: Mapped[str] = mapped_column(String(16))
    # alert | escalation | reply
    kind: Mapped[str] = mapped_column(String(16))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    data: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    urgent: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(16), default="pending")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    last_error: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = _created_at()
    sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    # Khai báo quan hệ để khi ghi cùng lúc, SQLAlchemy ghi sự kiện/câu trả lời trước rồi mới ghi hàng đợi.
    event: Mapped[Event | None] = relationship()
    reply: Mapped[Reply | None] = relationship()


class ScamReport(Base):
    """Tin lừa đảo gia đình gửi lên kho cộng đồng. Chỉ có chữ, không bao giờ có ảnh."""

    __tablename__ = "scam_reports"
    __table_args__ = (CheckConstraint("status IN ('pending', 'verified', 'rejected')", name="status"),)

    id: Mapped[str] = _id_column()
    family_hash: Mapped[str] = mapped_column(String(64), index=True)
    content: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(String(300), default="")
    scenarios: Mapped[list[str]] = mapped_column(JSON, default=list)
    signals: Mapped[list[str]] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = _created_at()


class ScamIndicator(Base):
    """Số điện thoại, tên miền, số tài khoản xuất hiện trong tin lừa đảo đã được báo cáo."""

    __tablename__ = "scam_indicators"
    __table_args__ = (
        UniqueConstraint("kind", "value"),
        CheckConstraint("kind IN ('phone', 'url', 'bank_account')", name="kind"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kind: Mapped[str] = mapped_column(String(16))
    value: Mapped[str] = mapped_column(String(255))
    # Số gia đình KHÁC NHAU đã báo, để một gia đình không thổi phồng được con số.
    report_count: Mapped[int] = mapped_column(Integer, default=0)
    first_reported_at: Mapped[datetime] = _created_at()
    last_reported_at: Mapped[datetime] = _created_at()


class ScamIndicatorReport(Base):
    __tablename__ = "scam_indicator_reports"

    indicator_id: Mapped[int] = mapped_column(ForeignKey("scam_indicators.id", ondelete="CASCADE"), primary_key=True)
    family_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = _created_at()

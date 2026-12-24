"""Bảng dữ liệu. Mọi dữ liệu của một gia đình xoá theo gia đình (ON DELETE CASCADE).

Kho lừa đảo cộng đồng (scam_reports, scam_indicators) không trỏ tới gia đình nào, chỉ giữ mã băm,
để gia đình xoá tài khoản thì số lần báo cáo vẫn còn mà không lần ngược được ai đã báo.
"""

from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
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
    # Cài đặt cho máy bố mẹ do người con chỉnh từ xa; khuôn ở src/schemas/settings.py.
    settings: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, server_default=text("'{}'"))
    # Đổi giọng đọc người con đề xuất, chờ bố mẹ đồng ý (src/services/voice_proposals.py).
    voice_proposal: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = _created_at()

    members: Mapped[list["Member"]] = relationship(
        back_populates="family", order_by="Member.created_at", passive_deletes=True
    )


class Member(Base):
    __tablename__ = "members"
    __table_args__ = (
        CheckConstraint("role IN ('parent', 'child')", name="role"),
        CheckConstraint("title IN ('mẹ', 'bố', 'ông', 'bà')", name="title"),
    )

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(8))
    display_name: Mapped[str] = mapped_column(String(50))
    # Cách gọi riêng của người bố mẹ này; rỗng thì theo cách gọi chung của gia đình (Family.parent_title).
    title: Mapped[str | None] = mapped_column(String(8))
    phone: Mapped[str | None] = mapped_column(String(15))
    telegram_chat_id: Mapped[int | None] = mapped_column(BigInteger, unique=True)
    consented_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Cài đặt riêng của người này (giờ yên tĩnh…); khuôn ở src/schemas/settings.py.
    settings: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, server_default=text("'{}'"))
    # Hồ sơ (bệnh nền, dị ứng, nơi khám…): dữ liệu sức khoẻ nên mã hoá AES-GCM rồi mới lưu (src/services/family_info.py).
    profile_enc: Mapped[str | None] = mapped_column(Text)
    # Lúc ghi hồ sơ lần cuối, để biết hồ sơ đã lâu chưa xem lại mà không phải giải mã. Hồ sơ ghi trước khi có cột
    # này thì rỗng: coi như ghi lúc tạo thành viên.
    profile_updated_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Ngày (giờ Việt Nam) đã gửi bản tin buổi tối cho người con này, để mỗi ngày chỉ gửi một lần.
    last_digest_on: Mapped[date | None] = mapped_column(Date)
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
    # Chữ máy bố mẹ đọc được trong ảnh (OCR trên máy, có thể sai). Ảnh hết hạn lưu thì chữ này vẫn còn.
    image_text: Mapped[str | None] = mapped_column(Text)
    image_key: Mapped[str | None] = mapped_column(String(200))
    image_type: Mapped[str | None] = mapped_column(String(32))
    # None: không cần báo; pending: đang gửi; delivered: đã tới ít nhất một máy; failed: không tới được máy nào.
    alert_state: Mapped[str | None] = mapped_column(String(16))
    notified_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    escalated_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    seen_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    seen_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    # "Tôi nhận việc này" (B5): người con lo việc này, các con khác khỏi gọi trùng.
    claimed_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    claimed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Câu trả lời lấy từ lời con dặn (nếu có).
    note_id: Mapped[str | None] = mapped_column(ForeignKey("family_notes.id", ondelete="SET NULL"))
    # Người nên gọi theo câu trả lời (từ danh bạ gia đình), chụp lại lúc trả lời để sửa danh bạ sau không đổi lịch sử.
    call_name: Mapped[str | None] = mapped_column(String(60))
    call_phone: Mapped[str | None] = mapped_column(String(15))
    feedback: Mapped[str | None] = mapped_column(String(16))
    feedback_note: Mapped[str | None] = mapped_column(String(300))
    # Bố mẹ bấm "Câu trả lời có giúp không?": số liệu để đo giá trị khi dùng thử.
    helpful: Mapped[bool | None] = mapped_column(Boolean)
    helpful_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    reported_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Có người trong nhà bấm "Báo câu trả lời sai hoặc không phù hợp" (chi tiết ở content_reports).
    content_reported_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Người con bỏ qua gợi ý "viết lời dặn" cho câu này, hoặc đã viết lời dặn từ gợi ý đó.
    note_hint_closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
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
    # Rỗng khi người con chỉ gửi lời nhắn thoại.
    text: Mapped[str] = mapped_column(String(300))
    audio_key: Mapped[str | None] = mapped_column(String(200))
    audio_type: Mapped[str | None] = mapped_column(String(32))
    note_id: Mapped[str | None] = mapped_column(ForeignKey("family_notes.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = _created_at()


class FamilyNote(Base):
    """Lời con dặn: câu trả lời người con soạn sẵn (có thể kèm giọng thật) để Hỏi Con trả lời khi con vắng nhà."""

    __tablename__ = "family_notes"

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    created_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    # Câu hỏi gốc khi lời dặn được lưu từ một câu trả lời. Không đặt khoá ngoại để tránh vòng events <-> notes;
    # sự kiện chỉ bị xoá cùng cả gia đình nên không có giá trị treo.
    source_event_id: Mapped[str | None] = mapped_column(String(32))
    question: Mapped[str] = mapped_column(String(200))
    answer: Mapped[str] = mapped_column(String(1000))
    audio_key: Mapped[str | None] = mapped_column(String(200))
    audio_type: Mapped[str | None] = mapped_column(String(32))
    use_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _created_at()


class FamilyContact(Base):
    """Danh bạ tin cậy do người con ghi: bác sĩ, hàng xóm, người thân. Bố mẹ hỏi số là có ngay, có nút gọi."""

    __tablename__ = "family_contacts"

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    relation: Mapped[str] = mapped_column(String(40), default="")
    phone: Mapped[str] = mapped_column(String(15))
    note: Mapped[str] = mapped_column(String(200), default="")
    emergency: Mapped[bool] = mapped_column(Boolean, default=False)
    show_on_parent_home: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _created_at()


class Appointment(Base):
    """Lịch hẹn (khám bệnh, việc gia đình). Máy bố mẹ tự đặt nhắc; bố mẹ hỏi "mai có lịch gì" là có câu trả lời."""

    __tablename__ = "appointments"
    __table_args__ = (Index("ix_appointments_family_starts", "family_id", "starts_at"),)

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    member_id: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    created_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(120))
    place: Mapped[str] = mapped_column(String(200), default="")
    starts_at: Mapped[datetime] = mapped_column(UTCDateTime)
    note: Mapped[str] = mapped_column(String(300), default="")
    # Nhắc trước bao nhiêu phút, ví dụ [1440, 120]: trước một ngày và trước hai giờ.
    reminders: Mapped[list[int]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = _created_at()


class InfoReview(Base):
    """Người con bấm "Vẫn đúng" cho một thông tin cũ (lời dặn, người trong danh bạ, hồ sơ, đơn thuốc).

    Ghi riêng, không đụng `updated_at` hay `confirmed_at` của thông tin đó: đơn thuốc dùng `confirmed_at` để tính
    giờ uống bỏ lỡ, lời dặn hiện ngày sửa cho người con.
    """

    __tablename__ = "info_reviews"
    __table_args__ = (
        UniqueConstraint("family_id", "kind", "item_id"),
        CheckConstraint("kind IN ('note', 'contact', 'profile', 'prescription')", name="kind"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(16))
    # Không đặt khoá ngoại: trỏ tới bốn bảng khác nhau. Thông tin bị xoá thì dòng này thừa nhưng vô hại.
    item_id: Mapped[str] = mapped_column(String(32))
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime] = mapped_column(UTCDateTime)


class Checkin(Base):
    """Hỏi thăm mỗi sáng: bố mẹ bấm Khoẻ / Hơi mệt / Không khoẻ; tới giờ hẹn chưa trả lời thì ghi "missed" và báo con."""

    __tablename__ = "checkins"
    __table_args__ = (
        UniqueConstraint("member_id", "day"),
        CheckConstraint("status IN ('good', 'tired', 'unwell', 'missed')", name="status"),
        Index("ix_checkins_family_day", "family_id", "day"),
    )

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"))
    day: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(8))
    answered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = _created_at()


class VoiceProfile(Base):
    """Giọng nhân bản của một người con, làm khi chính người đó đồng ý và tự thu giọng.

    Bản thu gốc chỉ giữ tới khi nhân bản xong rồi xoá; nhà cung cấp giữ giọng theo `provider_voice_id`.
    """

    __tablename__ = "voice_profiles"
    __table_args__ = (CheckConstraint("status IN ('pending', 'processing', 'ready', 'failed')", name="status"),)

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"), unique=True)
    provider: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(16), default="pending")
    provider_voice_id: Mapped[str | None] = mapped_column(String(200))
    sample_key: Mapped[str | None] = mapped_column(String(200))
    sample_type: Mapped[str | None] = mapped_column(String(32))
    consent_text: Mapped[str] = mapped_column(String(500))
    consented_at: Mapped[datetime] = _created_at()
    # Bố mẹ đã nghe thử và đồng ý bản thu này (B7). Thu lại thì xoá, phải hỏi lại.
    approved_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    error: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = _created_at()
    updated_at: Mapped[datetime] = _created_at()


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
    # Bố hay mẹ uống đơn này. Rỗng: chưa rõ, người con phải chọn. Gỡ người đó thì đơn mất theo, để không bao giờ
    # thành thuốc của người còn lại.
    member_id: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"))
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


class DoseLog(Base):
    """Một giờ uống thuốc trong ngày (giờ Việt Nam): bố mẹ bấm "Đã uống" (taken), hoặc quá giờ chưa bấm (missed).

    Ghi theo giờ uống, không theo từng thuốc, vì lời nhắc trên máy bố mẹ gom các thuốc cùng giờ thành một.
    """

    __tablename__ = "dose_logs"
    __table_args__ = (
        UniqueConstraint("member_id", "day", "time"),
        CheckConstraint("status IN ('taken', 'missed')", name="status"),
    )

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"), index=True)
    # Người uống thuốc. Rỗng chỉ ở dòng cũ (trước khi tách riêng từng người) hoặc người đó đã được gỡ.
    member_id: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    day: Mapped[date] = mapped_column(Date)
    time: Mapped[str] = mapped_column(String(5))  # "HH:MM"
    status: Mapped[str] = mapped_column(String(8))
    recorded_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = _created_at()


class BloodPressure(Base):
    """Một lần đo huyết áp ở nhà do bố mẹ (hoặc con) nhập. Con số là dữ liệu sức khoẻ: mã hoá trong `reading_enc`."""

    __tablename__ = "blood_pressures"
    __table_args__ = (
        # App gửi lại khi mạng chập chờn thì không ghi thành hai lần đo.
        UniqueConstraint("member_id", "client_request_id"),
        Index("ix_blood_pressures_family_measured", "family_id", "measured_at"),
    )

    id: Mapped[str] = _id_column()
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    # Người được đo (luôn là bố mẹ).
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"))
    client_request_id: Mapped[str] = mapped_column(String(64))
    reading_enc: Mapped[str] = mapped_column(Text)
    measured_at: Mapped[datetime] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = _created_at()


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


class ContentReport(Base):
    """Người trong nhà báo một câu trả lời của Hỏi Con sai, nguy hiểm hay khó chịu (điều kiện của Google Play cho
    nội dung do AI tạo). Người vận hành xem bằng `make -C backend reports` để sửa luật, prompt hay kiến thức."""

    __tablename__ = "content_reports"
    __table_args__ = (
        UniqueConstraint("event_id", "member_id"),
        CheckConstraint("reason IN ('wrong', 'harmful', 'offensive', 'other')", name="reason"),
        Index("ix_content_reports_created", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id", ondelete="CASCADE"))
    event_id: Mapped[str] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"))
    member_id: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"))
    reason: Mapped[str] = mapped_column(String(16))
    note: Mapped[str] = mapped_column(String(300), default="")
    # Ai trả lời lúc đó (rules | llm | note | family), chụp lại để thống kê theo nguồn.
    analyzer: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = _created_at()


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

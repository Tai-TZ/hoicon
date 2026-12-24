"""Sổ huyết áp đo ở nhà: ghi số, xếp mức để nhắc, và báo con khi số rất cao.

Đây là sổ ghi chép, không chẩn đoán và không gợi ý đổi thuốc. Các mốc lấy từ nguồn công khai (đọc ngày 22/12/2026):
- Rất cao: trên 180 hoặc trên 120. Hiệp hội Tim mạch Hoa Kỳ (AHA) khuyên chờ ít nhất 1 phút rồi đo lại; vẫn cao mà
  có đau ngực, khó thở, đau lưng, tê, yếu, đổi thị lực, nói khó thì gọi cấp cứu; không có dấu hiệu thì liên hệ bác sĩ.
  heart.org, "When To Call 911 About High Blood Pressure"
- Cao: từ 135/85 khi đo ở nhà. NHS, nhs.uk/conditions/high-blood-pressure
- Thấp: dưới 90/60. NHS, nhs.uk/conditions/low-blood-pressure-hypotension

Con số được mã hoá khi lưu và không bao giờ nằm trong nội dung thông báo.
"""

import json
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from pydantic import BaseModel, Field, ValidationError, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import VIETNAM
from src.core.security import Cipher
from src.db.models import AlertDelivery, BloodPressure, Family, Member
from src.services.families import family_members, titles_for
from src.services.titles import Titles

Level = Literal["very_high", "high", "normal", "low"]
AlertStage = Literal["first", "again", "symptoms"]

# Hai lần rất cao trong khoảng này tính là một đợt: lần đầu báo "vừa đo", lần sau báo "đo lại vẫn cao", rồi thôi.
EPISODE = timedelta(hours=1)
# Báo chậm hơn lúc đo chừng này (máy bố mẹ mất mạng) thì nói rõ giờ đo, để con không tưởng là vừa đo.
LATE = timedelta(minutes=10)


class Reading(BaseModel):
    systolic: int = Field(ge=50, le=300, description="Số trên (tâm thu), mmHg")
    diastolic: int = Field(ge=30, le=200, description="Số dưới (tâm trương), mmHg")
    pulse: int | None = Field(default=None, ge=30, le=220, description="Nhịp tim mỗi phút")
    # Bố mẹ bấm "Có" khi được hỏi có dấu hiệu nguy hiểm không.
    symptoms: bool = False

    @model_validator(mode="after")
    def _top_above_bottom(self) -> "Reading":
        if self.systolic <= self.diastolic:
            raise ValueError("Số trên phải lớn hơn số dưới")
        return self


@dataclass(frozen=True)
class Entry:
    row: BloodPressure
    reading: Reading

    @property
    def level(self) -> Level:
        return level_of(self.reading)


def level_of(reading: Reading) -> Level:
    if reading.systolic > 180 or reading.diastolic > 120:
        return "very_high"
    if reading.systolic >= 135 or reading.diastolic >= 85:
        return "high"
    if reading.systolic < 90 or reading.diastolic < 60:
        return "low"
    return "normal"


def _open(row: BloodPressure, cipher: Cipher) -> Entry | None:
    try:
        return Entry(row, Reading.model_validate(json.loads(cipher.decrypt_text(row.reading_enc))))
    except (ValueError, ValidationError):
        # Khoá server đã đổi hoặc dữ liệu hỏng: bỏ dòng này thay vì làm hỏng cả sổ.
        return None


async def entries_since(
    session: AsyncSession, family_id: str, since: datetime, cipher: Cipher, member_id: str | None = None
) -> list[Entry]:
    """Các lần đo từ `since`, mới nhất trước."""
    query = (
        select(BloodPressure)
        .where(BloodPressure.family_id == family_id, BloodPressure.measured_at >= since)
        .order_by(BloodPressure.measured_at.desc())
    )
    if member_id:
        query = query.where(BloodPressure.member_id == member_id)
    return [entry for row in await session.scalars(query) if (entry := _open(row, cipher))]


async def find(session: AsyncSession, family_id: str, entry_id: str, cipher: Cipher) -> Entry | None:
    row = await session.scalar(
        select(BloodPressure).where(BloodPressure.id == entry_id, BloodPressure.family_id == family_id)
    )
    return _open(row, cipher) if row else None


async def _sent_before(session: AsyncSession, member_id: str, request_id: str) -> BloodPressure | None:
    return await session.scalar(
        select(BloodPressure).where(BloodPressure.member_id == member_id, BloodPressure.client_request_id == request_id)
    )


async def record(
    session: AsyncSession,
    family: Family,
    parent: Member,
    reading: Reading,
    request_id: str,
    cipher: Cipher,
    now: datetime,
    measured_at: datetime | None = None,
) -> Entry:
    """Ghi một lần đo và commit. Gửi lại cùng `request_id` thì trả lần đã ghi, không báo con lần nữa."""
    measured_at = measured_at or now
    if existing := await _sent_before(session, parent.id, request_id):
        return _open(existing, cipher) or Entry(existing, reading)
    row = BloodPressure(
        family_id=family.id,
        member_id=parent.id,
        client_request_id=request_id,
        reading_enc=cipher.encrypt_text(reading.model_dump_json()),
        measured_at=measured_at,
    )
    entry = Entry(row, reading)
    if entry.level == "very_high":
        recent = await entries_since(session, family.id, measured_at - EPISODE, cipher, parent.id)
        before = sum(e.level == "very_high" for e in recent)
        if before < 2:
            await _alert(session, family, parent, "again" if before else "first", measured_at, now)
    session.add(row)
    try:
        await session.commit()
    except IntegrityError:
        # Hai request giống nhau tới cùng lúc: request kia đã ghi trước.
        await session.rollback()
        existing = await _sent_before(session, parent.id, request_id)
        if existing is None:
            raise
        return _open(existing, cipher) or Entry(existing, reading)
    return entry


async def report_symptoms(
    session: AsyncSession, family: Family, parent: Member, entry: Entry, cipher: Cipher, now: datetime
) -> Entry:
    """Bố mẹ bấm "Có dấu hiệu": ghi vào lần đo và báo khẩn mọi người con. Bấm lại không báo thêm."""
    if entry.reading.symptoms:
        return entry
    reading = entry.reading.model_copy(update={"symptoms": True})
    entry.row.reading_enc = cipher.encrypt_text(reading.model_dump_json())
    await _alert(session, family, parent, "symptoms", entry.row.measured_at, now)
    await session.commit()
    return Entry(entry.row, reading)


def alert_text(stage: AlertStage, who: str, titles: Titles) -> tuple[str, str]:
    if stage == "symptoms":
        return (
            f"{who} báo có dấu hiệu nguy hiểm",
            f"{who} đo huyết áp rất cao và bấm có dấu hiệu như đau ngực, khó thở, tê yếu. Gọi ngay, và gọi 115.",
        )
    if stage == "again":
        return (
            f"{who} đo lại, huyết áp vẫn rất cao",
            f"Bạn gọi cho {titles.parent} ngay và liên hệ bác sĩ. Mở Hỏi Con để xem số.",
        )
    return (
        f"{who} vừa đo huyết áp rất cao",
        f"Hỏi Con đã nhắc {titles.parent} ngồi nghỉ rồi đo lại. Bạn gọi hỏi thăm nhé.",
    )


def late_note(measured_at: datetime, now: datetime) -> str:
    """Câu nói rõ giờ đo khi tin tới muộn; rỗng khi tin tới ngay."""
    if now - measured_at < LATE:
        return ""
    taken = measured_at.astimezone(VIETNAM)
    day = "" if taken.date() == now.astimezone(VIETNAM).date() else f" ngày {taken.day}/{taken.month}"
    return f" Lần đo này lúc {taken:%H:%M}{day}, tin tới muộn vì máy mất mạng."


async def _alert(
    session: AsyncSession, family: Family, parent: Member, stage: AlertStage, measured_at: datetime, now: datetime
) -> None:
    members = await family_members(session, family.id)
    titles = titles_for(family, members, parent.id)
    who = titles.Parent if parent.display_name == titles.parent else parent.display_name
    title, body = alert_text(stage, who, titles)
    note = late_note(measured_at, now)
    if note and stage == "first":
        title = f"{who} đo huyết áp rất cao"
    session.add_all(
        AlertDelivery(
            family_id=family.id,
            member_id=child.id,
            channel="push",
            kind="blood_pressure",
            title=title,
            body=body + note,
            data={"type": "blood_pressure", "member_id": parent.id, "stage": stage},
            urgent=True,
        )
        for child in members
        if child.role == "child"
    )

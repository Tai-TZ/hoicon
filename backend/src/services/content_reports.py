"""Báo câu trả lời sai hoặc không phù hợp: điều kiện của Google Play cho nội dung do AI tạo, và để Hỏi Con tốt lên.

Ai trong nhà cũng báo được, ngay trong app. Bố mẹ báo thì người con được báo (không khẩn) để xem lại câu đó với
bố mẹ. Người vận hành đọc các báo cáo bằng `make -C backend reports` (src/reports.py) để sửa luật, prompt, kiến thức.
"""

from datetime import datetime
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import AlertDelivery, ContentReport, Event, Family, Member
from src.services.families import family_members, titles_for

Reason = Literal["wrong", "harmful", "offensive", "other"]
REASON_WORDS: dict[str, str] = {
    "wrong": "sai",
    "harmful": "có thể gây hại",
    "offensive": "khó chịu, không phù hợp",
    "other": "có vấn đề",
}


async def report(
    session: AsyncSession, family: Family, member: Member, event: Event, reason: Reason, note: str, now: datetime
) -> ContentReport:
    """Mỗi người báo một lần cho mỗi câu; báo lại thì sửa lý do."""
    found = await session.scalar(
        select(ContentReport).where(ContentReport.event_id == event.id, ContentReport.member_id == member.id)
    )
    first_time = found is None
    if found is None:
        found = ContentReport(family_id=family.id, event_id=event.id, member_id=member.id, analyzer=event.analyzer)
        session.add(found)
    found.reason, found.note, found.created_at = reason, note.strip(), now
    event.content_reported_at = event.content_reported_at or now
    if first_time and member.role == "parent":
        members = await family_members(session, family.id)
        titles = titles_for(family, members, member.id)
        session.add_all(
            AlertDelivery(
                family_id=family.id,
                member_id=child.id,
                event_id=event.id,
                channel="push",
                kind="content_report",
                title=f"{titles.Parent} báo một câu trả lời {REASON_WORDS[reason]}",
                body=f"Câu “{event.title}”. Bạn mở xem và nói lại với {titles.parent} cho đúng nhé.",
                data={"type": "content_report", "event_id": event.id},
                urgent=False,
            )
            for child in members
            if child.role == "child"
        )
    return found

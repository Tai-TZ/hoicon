"""Số liệu đợt dùng thử: chỉ số tổng hợp, không đọc nội dung câu hỏi hay câu trả lời nào.

Chạy: python -m src.stats --days 28   (hoặc make -C backend stats)
Dùng để trả lời câu hỏi "Hỏi Con có giúp được gia đình không?" bằng con số.
"""

import argparse
import asyncio
from dataclasses import dataclass
from datetime import datetime, timedelta
from statistics import median

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import utcnow
from src.core.config import get_settings
from src.db.models import Checkin, Event, Family, FamilyNote, Member, Reply
from src.db.session import create_engine, create_sessionmaker


@dataclass(frozen=True)
class PilotStats:
    days: int
    families: int
    active_families: int
    questions: int
    questions_per_family_week: float
    answered_by_hoicon: int
    by_source: dict[str, int]
    forwarded: int
    forwarded_replied: int
    median_reply_minutes: float | None
    helpful_yes: int
    helpful_no: int
    notes_created: int
    red_alerts: int
    checkins_answered: int
    checkins_missed: int
    checkins_unwell: int

    @property
    def self_answered_rate(self) -> float:
        return self.answered_by_hoicon / self.questions if self.questions else 0.0

    @property
    def helpful_rate(self) -> float | None:
        total = self.helpful_yes + self.helpful_no
        return self.helpful_yes / total if total else None


async def collect(session: AsyncSession, days: int, now: datetime | None = None) -> PilotStats:
    now = now or utcnow()
    since = now - timedelta(days=days)
    events = list(await session.scalars(select(Event).where(Event.created_at >= since)))
    asked_by_parents = {m.id for m in await session.scalars(select(Member).where(Member.role == "parent"))}
    parent_events = [e for e in events if e.asked_by in asked_by_parents]

    first_reply: dict[str, datetime] = {}
    for event_id, at in await session.execute(
        select(Reply.event_id, func.min(Reply.created_at)).where(Reply.created_at >= since).group_by(Reply.event_id)
    ):
        if event_id:
            first_reply[event_id] = at if at.tzinfo else at.replace(tzinfo=now.tzinfo)

    by_source: dict[str, int] = {}
    answered = forwarded = replied = 0
    waits: list[float] = []
    for event in parent_events:
        if event.needs_review:
            forwarded += 1
            if event.id in first_reply:
                replied += 1
                waits.append((first_reply[event.id] - event.created_at).total_seconds() / 60)
        else:
            answered += 1
            by_source[event.analyzer] = by_source.get(event.analyzer, 0) + 1

    active = {e.family_id for e in parent_events}
    checkins = list(await session.scalars(select(Checkin).where(Checkin.created_at >= since)))
    weeks = max(days / 7, 1)
    return PilotStats(
        days=days,
        families=await session.scalar(select(func.count()).select_from(Family)) or 0,
        active_families=len(active),
        questions=len(parent_events),
        questions_per_family_week=round(len(parent_events) / len(active) / weeks, 1) if active else 0.0,
        answered_by_hoicon=answered,
        by_source=by_source,
        forwarded=forwarded,
        forwarded_replied=replied,
        median_reply_minutes=round(median(waits), 1) if waits else None,
        helpful_yes=sum(1 for e in parent_events if e.helpful is True),
        helpful_no=sum(1 for e in parent_events if e.helpful is False),
        notes_created=await session.scalar(
            select(func.count()).select_from(FamilyNote).where(FamilyNote.created_at >= since)
        )
        or 0,
        red_alerts=sum(1 for e in parent_events if e.risk == "red"),
        checkins_answered=sum(1 for c in checkins if c.status != "missed"),
        checkins_missed=sum(1 for c in checkins if c.status == "missed"),
        checkins_unwell=sum(1 for c in checkins if c.status == "unwell"),
    )


def render(s: PilotStats) -> str:
    def pct(value: float | None) -> str:
        return "chưa có" if value is None else f"{value:.0%}"

    sources = ", ".join(f"{k}: {v}" for k, v in sorted(s.by_source.items())) or "chưa có"
    checkin_total = s.checkins_answered + s.checkins_missed
    lines = [
        f"Số liệu {s.days} ngày gần nhất",
        f"Gia đình: {s.families} (có hỏi trong kỳ: {s.active_families})",
        f"Câu bố mẹ hỏi: {s.questions} ({s.questions_per_family_week} câu / gia đình / tuần)",
        f"Hỏi Con tự trả lời, không làm phiền con: {s.answered_by_hoicon} ({pct(s.self_answered_rate)}) — {sources}",
        f"Chuyển cho con: {s.forwarded}, con đã trả lời {s.forwarded_replied}, "
        f"thời gian chờ trung vị: {'chưa có' if s.median_reply_minutes is None else f'{s.median_reply_minutes} phút'}",
        f"Bố mẹ thấy câu trả lời có ích: {s.helpful_yes} có / {s.helpful_no} không ({pct(s.helpful_rate)})",
        f"Lời dặn mới: {s.notes_created}",
        f"Cảnh báo Đỏ: {s.red_alerts}",
        f"Hỏi thăm buổi sáng: trả lời {s.checkins_answered}/{checkin_total}, không khoẻ {s.checkins_unwell}",
    ]
    return "\n".join(lines)


async def main(days: int) -> None:
    engine = create_engine(get_settings().database_url_resolved)
    try:
        async with create_sessionmaker(engine)() as session:
            print(render(await collect(session, days)))
    finally:
        await engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Số liệu đợt dùng thử Hỏi Con (chỉ số tổng hợp).")
    parser.add_argument("--days", type=int, default=28)
    asyncio.run(main(parser.parse_args().days))

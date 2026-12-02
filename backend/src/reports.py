"""Các câu trả lời người dùng báo sai hoặc không phù hợp, để người vận hành xem và sửa.

Chạy: python -m src.reports --days 30   (hoặc make -C backend reports days=30)
Khác src/stats.py: lệnh này CÓ đọc nội dung (câu hỏi, câu trả lời được báo), vì phải đọc mới sửa được.
Không in ảnh, tên hay số điện thoại của gia đình; chính sách trong app nói rõ người vận hành xem các câu bị báo.
"""

import argparse
import asyncio
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import VIETNAM, utcnow
from src.core.config import get_settings
from src.db.models import ContentReport, Event, Member
from src.db.session import create_engine, create_sessionmaker
from src.services.analysis.guardrails import sanitize_text
from src.services.content_reports import REASON_WORDS


@dataclass(frozen=True)
class ReportRow:
    created_at: datetime
    reason: str
    note: str
    by_role: str
    analyzer: str
    kind: str
    risk: str
    question: str
    answer: str


async def collect(session: AsyncSession, days: int, now: datetime | None = None) -> list[ReportRow]:
    since = (now or utcnow()) - timedelta(days=days)
    rows = await session.execute(
        select(ContentReport, Event, Member.role)
        .join(Event, Event.id == ContentReport.event_id)
        .outerjoin(Member, Member.id == ContentReport.member_id)
        .where(ContentReport.created_at >= since)
        .order_by(ContentReport.created_at.desc())
    )
    # Số điện thoại trong câu hỏi, câu trả lời bị che: người vận hành cần biết câu sai ở đâu, không cần số của ai.
    return [
        ReportRow(
            created_at=report.created_at,
            reason=report.reason,
            note=report.note,
            by_role=role or "?",
            analyzer=report.analyzer,
            kind=event.kind,
            risk=event.risk,
            question=sanitize_text(event.question_text or ("[ảnh] " + (event.image_text or "")), set()),
            answer=sanitize_text(f"{event.title}. {event.answer}", set()),
        )
        for report, event, role in rows
    ]


def render(rows: list[ReportRow], days: int) -> str:
    if not rows:
        return f"Không có câu trả lời nào bị báo trong {days} ngày qua."
    lines = [f"{len(rows)} câu trả lời bị báo trong {days} ngày qua (mới nhất trước):", ""]
    for row in rows:
        when = row.created_at.astimezone(VIETNAM).strftime("%d/%m %H:%M")
        who = "bố mẹ" if row.by_role == "parent" else "người con" if row.by_role == "child" else "?"
        lines.append(f"- {when} | {REASON_WORDS[row.reason]} | {who} báo | {row.analyzer} | {row.kind}/{row.risk}")
        lines.append(f"  Hỏi: {row.question[:300]}")
        lines.append(f"  Đáp: {row.answer[:300]}")
        if row.note:
            lines.append(f"  Ghi chú: {row.note}")
    return "\n".join(lines)


async def main(days: int) -> None:
    engine = create_engine(get_settings().database_url_resolved)
    try:
        async with create_sessionmaker(engine)() as session:
            print(render(await collect(session, days), days))
    finally:
        await engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Các câu trả lời Hỏi Con bị báo sai hoặc không phù hợp.")
    parser.add_argument("--days", type=int, default=30)
    asyncio.run(main(parser.parse_args().days))

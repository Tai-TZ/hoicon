"""Đọc sự kiện của MỘT gia đình. Mọi truy vấn đều lọc theo family_id lấy từ token, không bao giờ từ client."""

import base64
import binascii
from datetime import datetime

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import Event


def alert_status(event: Event) -> str:
    if event.alert_state is None:
        return "none"
    if event.seen_at is not None:
        return "seen"
    return event.alert_state


def encode_cursor(event: Event) -> str:
    return base64.urlsafe_b64encode(f"{event.created_at.isoformat()}|{event.id}".encode()).decode()


def decode_cursor(cursor: str) -> tuple[datetime, str] | None:
    try:
        created, event_id = base64.urlsafe_b64decode(cursor.encode()).decode().split("|", 1)
        return datetime.fromisoformat(created), event_id
    except (ValueError, binascii.Error, UnicodeDecodeError):
        return None


async def get(session: AsyncSession, family_id: str, event_id: str) -> Event | None:
    return await session.scalar(select(Event).where(Event.id == event_id, Event.family_id == family_id))


async def list_page(
    session: AsyncSession,
    family_id: str,
    limit: int,
    cursor: str | None = None,
    kind: str | None = None,
    risk: str | None = None,
) -> tuple[list[Event], str | None]:
    query = select(Event).where(Event.family_id == family_id)
    if kind:
        query = query.where(Event.kind == kind)
    if risk:
        query = query.where(Event.risk == risk)
    position = decode_cursor(cursor) if cursor else None
    if position:
        created, event_id = position
        query = query.where(or_(Event.created_at < created, and_(Event.created_at == created, Event.id < event_id)))
    rows = list(await session.scalars(query.order_by(Event.created_at.desc(), Event.id.desc()).limit(limit + 1)))
    page = rows[:limit]
    return page, encode_cursor(page[-1]) if len(rows) > limit else None


async def thread_history(
    session: AsyncSession, family_id: str, thread_id: str, limit: int = 3
) -> list[tuple[str | None, str]]:
    rows = await session.scalars(
        select(Event)
        .where(Event.family_id == family_id, Event.thread_id == thread_id)
        .order_by(Event.created_at.desc())
        .limit(limit)
    )
    return [(e.question_text, e.answer) for e in reversed(list(rows))]

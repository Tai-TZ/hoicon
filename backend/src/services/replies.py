from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import Event, Family, Member, Reply
from src.services.alerts import enqueue_reply
from src.services.families import family_members, titles_for


async def create_reply(session: AsyncSession, family: Family, member: Member, event_id: str | None, text: str) -> Reply:
    """Câu người con trả lời; báo đẩy tới mọi máy bố mẹ để đọc to."""
    reply = Reply(family_id=family.id, event_id=event_id, member_id=member.id, from_name=member.display_name, text=text)
    session.add(reply)
    await session.flush()
    members = await family_members(session, family.id)
    session.add_all(enqueue_reply(reply, members, titles_for(family, members)))
    return reply


async def latest_event_id(session: AsyncSession, family_id: str) -> str | None:
    return await session.scalar(
        select(Event.id).where(Event.family_id == family_id).order_by(Event.created_at.desc()).limit(1)
    )

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import utcnow
from src.db.models import Event, Family, FamilyNote, Member, Reply
from src.services.alerts import enqueue_reply
from src.services.families import family_members, titles_for
from src.services.storage import FileStorage


async def create_reply(
    session: AsyncSession,
    family: Family,
    member: Member,
    event_id: str | None,
    text: str,
    audio: tuple[bytes, str] | None = None,
    storage: FileStorage | None = None,
) -> Reply:
    """Câu người con trả lời (chữ và/hoặc giọng thật); báo đẩy tới mọi máy bố mẹ để đọc hoặc phát."""
    reply = Reply(family_id=family.id, event_id=event_id, member_id=member.id, from_name=member.display_name, text=text)
    session.add(reply)
    await session.flush()
    if audio and storage:
        reply.audio_key = f"families/{family.id}/replies/{reply.id}"
        reply.audio_type = audio[1]
        await storage.put(reply.audio_key, audio[0])
    members = await family_members(session, family.id)
    session.add_all(enqueue_reply(reply, members, titles_for(family, members)))
    return reply


async def save_as_note(
    session: AsyncSession,
    storage: FileStorage,
    reply: Reply,
    member: Member,
    event: Event,
    audio: tuple[bytes, str] | None,
) -> FamilyNote:
    """Lưu câu trả lời thành lời dặn: lần sau bố mẹ hỏi câu tương tự, Hỏi Con tự trả lời bằng lời của con."""
    now = utcnow()
    note = FamilyNote(
        family_id=reply.family_id,
        created_by=member.id,
        source_event_id=event.id,
        question=(event.question_text or "")[:200],
        answer=reply.text,
        created_at=now,
        updated_at=now,
    )
    session.add(note)
    await session.flush()
    if audio:
        note.audio_key = f"families/{reply.family_id}/notes/{note.id}"
        note.audio_type = audio[1]
        await storage.put(note.audio_key, audio[0])
    reply.note_id = note.id
    return note


async def latest_event_id(session: AsyncSession, family_id: str) -> str | None:
    return await session.scalar(
        select(Event.id).where(Event.family_id == family_id).order_by(Event.created_at.desc()).limit(1)
    )

"""Nối TelegramService với cơ sở dữ liệu: nối tài khoản bằng mã, lưu câu trả lời đúng gia đình."""

from collections.abc import Callable

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.db.models import Event, Family, Member
from src.services.families import consume_code, family_members, titles_for
from src.services.replies import create_reply, latest_event_id
from src.services.titles import Titles


class DbTelegramBridge:
    def __init__(self, sessionmaker: async_sessionmaker[AsyncSession], secret: str, wake: Callable[[], None]) -> None:
        self.sessionmaker = sessionmaker
        self.secret = secret
        self.wake = wake

    async def link(self, code: str, chat_id: int) -> str | None:
        async with self.sessionmaker() as session:
            pairing = await consume_code(session, self.secret, code, "telegram")
            member = await session.get(Member, pairing.member_id) if pairing else None
            if member is None:
                return None
            # Một chat chỉ nối với một người; nối lại thì bỏ nối cũ.
            await session.execute(
                update(Member).where(Member.telegram_chat_id == chat_id).values(telegram_chat_id=None)
            )
            member.telegram_chat_id = chat_id
            await session.commit()
            return member.display_name

    async def reply(self, chat_id: int, event_id: str | None, make_text: Callable[[Titles], str]) -> Titles | None:
        async with self.sessionmaker() as session:
            member = await session.scalar(
                select(Member).where(Member.telegram_chat_id == chat_id, Member.role == "child")
            )
            if member is None:
                return None
            family = await session.get(Family, member.family_id)
            if event_id:
                event = await session.get(Event, event_id)
                # Chặn bấm nút của cảnh báo thuộc gia đình khác (callback_data do client gửi lên).
                if event is None or event.family_id != family.id:
                    return None
            else:
                event_id = await latest_event_id(session, family.id)
                event = await session.get(Event, event_id) if event_id else None
            titles = titles_for(family, await family_members(session, family.id), event.asked_by if event else None)
            try:
                text = make_text(titles)
            except KeyError:
                return None
            await create_reply(session, family, member, event_id, text)
            await session.commit()
        self.wake()
        return titles

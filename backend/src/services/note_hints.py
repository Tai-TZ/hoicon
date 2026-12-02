"""Gợi ý viết lời dặn: bố mẹ hỏi một chuyện nhiều lần trong tuần thì nhắc người con viết sẵn câu trả lời.

Lời dặn càng nhiều thì người con càng ít bị làm phiền. Gợi ý gom các câu bố mẹ hỏi trong 7 ngày gần nhất theo cùng
cách so khớp với lời dặn (`notes.score`, chế độ chặt): một lời dặn viết cho câu đại diện sẽ trả lời được các câu
trong nhóm. Kèm bản nháp lấy từ câu người con đã trả lời trước đó, nếu có.

Không gợi ý cho câu về lừa đảo, cấp cứu, đơn thuốc chụp ảnh hay câu bị đánh giá Đỏ: những câu đó luôn phải qua bộ
luật và người con, không trả lời bằng lời dặn soạn sẵn.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import Event, FamilyNote, Member, Reply
from src.services import notes as family_notes

WINDOW_DAYS = 7
# Hỏi lại lần thứ hai là đủ biết bố mẹ hay quên chuyện này.
MIN_REPEATS = 2
MAX_HINTS = 3
HINT_KINDS = ("other", "document")

DraftFrom = Literal["reply", "assistant"]


@dataclass
class NoteHint:
    question: str  # câu hỏi gần nhất trong nhóm, để người con sửa lại thành câu của lời dặn
    events: list[Event]  # mới nhất trước
    draft_answer: str | None = None
    draft_from: DraftFrom | None = None

    @property
    def count(self) -> int:
        return len(self.events)

    @property
    def last_asked_at(self) -> datetime:
        return self.events[0].created_at


def same_topic(a: str, b: str) -> bool:
    """Một lời dặn viết cho câu này trả lời được câu kia (theo một trong hai chiều)."""
    return max(family_notes.score(a, b), family_notes.score(b, a)) >= family_notes.MATCH_THRESHOLD


async def _open_questions(session: AsyncSession, family_id: str, now: datetime) -> list[Event]:
    rows = await session.scalars(
        select(Event)
        .join(Member, Member.id == Event.asked_by)
        .where(
            Event.family_id == family_id,
            Member.role == "parent",
            Event.created_at >= now - timedelta(days=WINDOW_DAYS),
            Event.question_text.is_not(None),
            Event.note_id.is_(None),
            Event.note_hint_closed_at.is_(None),
            Event.kind.in_(HINT_KINDS),
            Event.risk != "red",
        )
        .order_by(Event.created_at.desc())
    )
    return list(rows)


def _group(events: list[Event], notes: list[FamilyNote]) -> list[list[Event]]:
    groups: list[list[Event]] = []
    for event in events:
        question = event.question_text or ""
        # Đã có lời dặn trả lời được (viết sau khi bố mẹ hỏi): không cần gợi ý nữa.
        if family_notes.best_match(question, notes):
            continue
        for group in groups:
            if same_topic(question, group[0].question_text or ""):
                group.append(event)
                break
        else:
            groups.append([event])
    return groups


async def _drafts(session: AsyncSession, family_id: str, hints: list[NoteHint]) -> None:
    """Bản nháp: câu người con trả lời gần nhất; không có thì câu trợ lý đã trả lời (người con phải xem lại)."""
    event_ids = [e.id for hint in hints for e in hint.events]
    replies: dict[str, str] = {}
    for reply in await session.scalars(
        select(Reply)
        .where(Reply.family_id == family_id, Reply.event_id.in_(event_ids), Reply.text != "")
        .order_by(Reply.created_at)
    ):
        replies[reply.event_id] = reply.text  # mới nhất ghi đè
    for hint in hints:
        for event in hint.events:
            if event.id in replies:
                hint.draft_answer, hint.draft_from = replies[event.id], "reply"
                break
        else:
            for event in hint.events:
                if event.analyzer == "llm" and not event.needs_review and event.answer:
                    hint.draft_answer, hint.draft_from = event.answer, "assistant"
                    break


async def hints(session: AsyncSession, family_id: str, now: datetime) -> list[NoteHint]:
    """Những chuyện bố mẹ hỏi từ MIN_REPEATS lần trong tuần mà chưa có lời dặn, hỏi nhiều nhất trước."""
    notes = await family_notes.for_family(session, family_id)
    groups = [g for g in _group(await _open_questions(session, family_id, now), notes) if len(g) >= MIN_REPEATS]
    groups.sort(key=lambda g: (len(g), g[0].created_at), reverse=True)
    found = [NoteHint(question=(g[0].question_text or "")[:200], events=g) for g in groups[:MAX_HINTS]]
    await _drafts(session, family_id, found)
    return found


async def close(session: AsyncSession, family_id: str, event_ids: list[str], now: datetime) -> None:
    """Bỏ qua gợi ý (hoặc đã viết lời dặn từ gợi ý): các câu này không được gom vào gợi ý nữa."""
    if not event_ids:
        return
    await session.execute(
        update(Event)
        .where(Event.family_id == family_id, Event.id.in_(event_ids), Event.note_hint_closed_at.is_(None))
        .values(note_hint_closed_at=now)
    )

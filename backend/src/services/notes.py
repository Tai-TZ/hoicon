"""Lời con dặn: tìm lời dặn khớp với câu bố mẹ hỏi.

So khớp theo từ (đã bỏ dấu, bỏ từ xưng hô và trợ từ). Ngưỡng đặt cao: trả nhầm lời dặn ("mật khẩu wifi" cho câu
"mật khẩu điện thoại") tệ hơn là không trả, vì khi không khớp câu hỏi vẫn đi tiếp tới trợ lý hoặc tới người con.
"""

import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import FamilyNote
from src.services.analysis.result import Analysis
from src.services.analysis.text import fold
from src.services.titles import Titles

# Xưng hô và trợ từ (đã bỏ dấu): không mang nghĩa của câu hỏi.
STOPWORDS = frozenset(
    "me bo ong ba con chau oi a ah nhe nha the thi la co khong gi sao nao ha ho voi cho minh nay do day vay ma va "
    "roi chua nhi di duoc lam phai u em anh chi cai nhung cac".split()
)
# Từ chung của câu hỏi ("uống lúc nào", "để ở đâu", "cách làm"): có mặt cũng không nói lên câu hỏi về chuyện gì.
GENERIC = frozenset(
    "thuoc uong luc gio may bao nhieu cach de dau khi nen can muon biet hoi dung mo bam xem lay ngay hom".split()
)
MATCH_THRESHOLD = 0.65
CONTEXT_THRESHOLD = 0.3


def tokens(text: str) -> list[str]:
    return [t for t in re.findall(r"\w+", fold(text)) if t not in STOPWORDS and (len(t) > 1 or t.isdigit())]


def score(question: str, note_question: str, strict: bool = True) -> float:
    """Độ khớp 0..1. `strict`: dùng để trả lời thay người con; không strict: chỉ để gợi ý ngữ cảnh cho LLM."""
    asked, noted = tokens(question), tokens(note_question)
    if not asked or not noted:
        return 0.0
    # Mọi từ đặc trưng của lời dặn ("huyết áp", "wifi") phải có trong câu hỏi: "thuốc tiểu đường uống lúc nào"
    # không được nhận câu trả lời của "thuốc huyết áp uống lúc nào" chỉ vì trùng mấy từ chung.
    distinctive = set(noted) - GENERIC
    if strict and distinctive and not distinctive <= set(asked):
        return 0.0
    shared = set(asked) & set(noted)
    if len(shared) < min(2, len(set(noted))):
        return 0.0
    value = 0.6 * len(shared) / len(set(noted)) + 0.4 * len(shared) / len(set(asked))
    # Cùng cụm hai từ liền nhau ("huyết áp", "mật khẩu") thì chắc hơn là các từ rời rạc.
    if set(zip(asked, asked[1:], strict=False)) & set(zip(noted, noted[1:], strict=False)):
        value += 0.1
    return min(value, 1.0)


@dataclass(frozen=True)
class NoteMatch:
    note: FamilyNote
    score: float


def rank(question: str, notes: list[FamilyNote], strict: bool = True) -> list[NoteMatch]:
    ranked = [NoteMatch(note, score(question, note.question, strict)) for note in notes]
    return sorted((m for m in ranked if m.score > 0), key=lambda m: m.score, reverse=True)


def best_match(question: str | None, notes: list[FamilyNote]) -> NoteMatch | None:
    if not question:
        return None
    ranked = rank(question, notes)
    return ranked[0] if ranked and ranked[0].score >= MATCH_THRESHOLD else None


def related(question: str | None, notes: list[FamilyNote], limit: int = 3) -> list[FamilyNote]:
    """Lời dặn gần với câu hỏi, đưa vào ngữ cảnh cho LLM."""
    if not question:
        return []
    return [m.note for m in rank(question, notes, strict=False) if m.score >= CONTEXT_THRESHOLD][:limit]


def note_answer(note: FamilyNote, titles: Titles) -> Analysis:
    return Analysis(
        kind="other",
        risk="green",
        confidence=0.9,
        title=f"Lời {titles.child} dặn",
        answer=note.answer,
    )


async def for_family(session: AsyncSession, family_id: str) -> list[FamilyNote]:
    rows = await session.scalars(
        select(FamilyNote).where(FamilyNote.family_id == family_id).order_by(FamilyNote.updated_at.desc())
    )
    return list(rows)


async def get(session: AsyncSession, family_id: str, note_id: str) -> FamilyNote | None:
    return await session.scalar(select(FamilyNote).where(FamilyNote.id == note_id, FamilyNote.family_id == family_id))

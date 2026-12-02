"""Hỏi lại thông tin cũ: lời dặn, danh bạ, hồ sơ, đơn thuốc quá 6 tháng chưa xem lại thì nhắc người con.

Số bác sĩ đổi, thuốc đổi; Hỏi Con đọc thông tin sai cho bố mẹ còn nguy hiểm hơn là không có. Người con mở ra
thấy vẫn đúng thì bấm "Vẫn đúng" (ghi vào `info_reviews`), sai thì sửa (sửa là tính như vừa xem lại).
Nhắc bằng một thông báo không khẩn, tối đa một lần mỗi REMIND_EVERY_DAYS ngày.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.errors import AppError
from src.db.models import AlertDelivery, Family, FamilyContact, FamilyNote, InfoReview, Member, Prescription
from src.services.families import family_members, titles_for

STALE_DAYS = 180
REMIND_EVERY_DAYS = 30
MAX_ITEMS = 20

Kind = Literal["note", "contact", "profile", "prescription"]


@dataclass(frozen=True)
class StaleItem:
    kind: Kind
    id: str
    title: str
    last_checked_at: datetime


async def _reviews(session: AsyncSession, family_id: str) -> dict[tuple[str, str], datetime]:
    rows = await session.scalars(select(InfoReview).where(InfoReview.family_id == family_id))
    return {(r.kind, r.item_id): r.reviewed_at for r in rows}


async def stale(session: AsyncSession, family_id: str, now: datetime) -> list[StaleItem]:
    """Thông tin đã quá STALE_DAYS ngày kể từ lần sửa hoặc lần bấm "Vẫn đúng" gần nhất, cũ nhất trước."""
    reviews = await _reviews(session, family_id)
    cutoff = now - timedelta(days=STALE_DAYS)
    candidates: list[StaleItem] = []

    def add(kind: Kind, item_id: str, title: str, changed: datetime) -> None:
        last = max(changed, reviews.get((kind, item_id), changed))
        if last < cutoff:
            candidates.append(StaleItem(kind, item_id, title, last))

    for note in await session.scalars(select(FamilyNote).where(FamilyNote.family_id == family_id)):
        add("note", note.id, note.question, note.updated_at)
    for contact in await session.scalars(select(FamilyContact).where(FamilyContact.family_id == family_id)):
        add(
            "contact",
            contact.id,
            f"{contact.name} ({contact.relation})" if contact.relation else contact.name,
            contact.updated_at,
        )
    members = await family_members(session, family_id)
    for member in members:
        if member.profile_enc is not None:
            add(
                "profile", member.id, f"Hồ sơ của {member.display_name}", member.profile_updated_at or member.created_at
            )
    for prescription in await session.scalars(
        select(Prescription).where(Prescription.family_id == family_id, Prescription.status == "confirmed")
    ):
        add("prescription", prescription.id, prescription.title, prescription.confirmed_at or prescription.created_at)
    candidates.sort(key=lambda item: item.last_checked_at)
    return candidates[:MAX_ITEMS]


async def _exists(session: AsyncSession, family_id: str, kind: Kind, item_id: str) -> bool:
    model = {"note": FamilyNote, "contact": FamilyContact, "profile": Member, "prescription": Prescription}[kind]
    found = await session.get(model, item_id)
    if found is None or found.family_id != family_id:
        return False
    if isinstance(found, Member):
        return found.profile_enc is not None
    if isinstance(found, Prescription):
        return found.status == "confirmed"
    return True


async def confirm(
    session: AsyncSession, family_id: str, member: Member, kind: Kind, item_id: str, now: datetime
) -> None:
    """Người con xem lại và thấy vẫn đúng."""
    if not await _exists(session, family_id, kind, item_id):
        raise AppError(404, "Không tìm thấy thông tin này.")
    review = await session.scalar(
        select(InfoReview).where(
            InfoReview.family_id == family_id, InfoReview.kind == kind, InfoReview.item_id == item_id
        )
    )
    if review is None:
        session.add(InfoReview(family_id=family_id, kind=kind, item_id=item_id, reviewed_by=member.id, reviewed_at=now))
    else:
        review.reviewed_by, review.reviewed_at = member.id, now


async def sweep(session: AsyncSession, family: Family, now: datetime) -> None:
    """Có thông tin cũ và đã REMIND_EVERY_DAYS ngày chưa nhắc thì nhắc mọi người con một lần (không khẩn)."""
    last = await session.scalar(
        select(func.max(AlertDelivery.created_at)).where(
            AlertDelivery.family_id == family.id, AlertDelivery.kind == "review"
        )
    )
    if last is not None and now - last < timedelta(days=REMIND_EVERY_DAYS):
        return
    items = await stale(session, family.id, now)
    if not items:
        return
    members = await family_members(session, family.id)
    titles = titles_for(family, members)
    count = f"{len(items)} thông tin" if len(items) < MAX_ITEMS else "Nhiều thông tin"
    body = (
        f"{count} đã hơn 6 tháng chưa xem lại, ví dụ “{items[0].title}”. "
        f"Số điện thoại, thuốc có thể đã đổi; bạn xem còn đúng không để Hỏi Con không đọc sai cho {titles.parent} nhé."
    )
    session.add_all(
        AlertDelivery(
            family_id=family.id,
            member_id=child.id,
            channel="push",
            kind="review",
            title=f"Xem lại thông tin của {titles.parent}",
            body=body[0].upper() + body[1:],
            data={"type": "review", "count": len(items)},
            urgent=False,
            created_at=now,
        )
        for child in members
        if child.role == "child"
    )

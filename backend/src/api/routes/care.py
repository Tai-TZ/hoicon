"""Chăm từ xa: hỏi thăm mỗi sáng và bản tin buổi tối cho người con."""

from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.core.clock import VIETNAM, utcnow
from src.db.models import Checkin
from src.services import care
from src.services.families import family_members

router = APIRouter(tags=["chăm từ xa"])


class CheckinIn(BaseModel):
    status: Literal["good", "tired", "unwell"]


class CheckinOut(BaseModel):
    id: str
    member_id: str
    member_name: str
    day: date
    status: Literal["good", "tired", "unwell", "missed"]
    answered_at: str | None

    @classmethod
    def of(cls, checkin: Checkin, names: dict[str, str]) -> "CheckinOut":
        return cls(
            id=checkin.id,
            member_id=checkin.member_id,
            member_name=names.get(checkin.member_id, ""),
            day=checkin.day,
            status=checkin.status,
            answered_at=checkin.answered_at.isoformat() if checkin.answered_at else None,
        )


class CheckinsOut(BaseModel):
    checkins: list[CheckinOut]


class DigestAppointment(BaseModel):
    title: str
    starts_at: str


class DigestCheckin(BaseModel):
    member_id: str
    name: str
    status: str


class DigestOut(BaseModel):
    day: date
    questions: int
    answered_by_hoicon: int
    forwarded: int
    waiting: int
    red_alerts: int
    checkins: list[DigestCheckin]
    doses_taken: int
    doses_missed: int
    blood_pressures: int
    # Chuyện hôm nay bố mẹ lại hỏi, nên viết lời dặn (xem GET /notes/hints).
    note_hint: str | None
    tomorrow: list[DigestAppointment]
    text: str


async def _names(session, family_id: str) -> dict[str, str]:
    return {m.id: m.display_name for m in await family_members(session, family_id)}


@router.post("/checkins", response_model=CheckinOut, dependencies=[limit_auth("checkin", 20, 3600)])
async def answer_checkin(body: CheckinIn, auth: AuthDep, session: SessionDep, container: ContainerDep) -> CheckinOut:
    """Bố mẹ trả lời hỏi thăm hôm nay. "Không khoẻ" thì báo mọi người con ngay."""
    if auth.member.role != "parent":
        raise HTTPException(status_code=403, detail="Hỏi thăm chỉ dành cho máy của bố mẹ.")
    checkin = await care.record_checkin(session, auth.family, auth.member, body.status, utcnow())
    await session.commit()
    container.dispatcher.wake()
    return CheckinOut.of(checkin, await _names(session, auth.family.id))


@router.get("/checkins", response_model=CheckinsOut)
async def list_checkins(
    auth: AuthDep, session: SessionDep, days: Annotated[int, Query(ge=1, le=90)] = 14
) -> CheckinsOut:
    """Hỏi thăm `days` ngày gần nhất, mới nhất trước (hôm nay là ngày đầu)."""
    today = care.vietnam_day(utcnow())
    found = await care.checkins_since(session, auth.family.id, today - timedelta(days=days - 1))
    names = await _names(session, auth.family.id)
    return CheckinsOut(checkins=[CheckinOut.of(c, names) for c in found])


@router.get("/digest", response_model=DigestOut)
async def digest(auth: ChildDep, session: SessionDep, day: date | None = None) -> DigestOut:
    """Bản tin một ngày (mặc định hôm nay): đúng nội dung thông báo buổi tối."""
    result = await care.build_digest(session, auth.family, day or care.vietnam_day(utcnow()))
    return DigestOut(
        day=result.day,
        questions=result.questions,
        answered_by_hoicon=result.answered_by_hoicon,
        forwarded=result.forwarded,
        waiting=result.waiting,
        red_alerts=result.red_alerts,
        checkins=[DigestCheckin(member_id=m, name=n, status=s) for m, n, s in result.checkins],
        doses_taken=result.doses_taken,
        doses_missed=result.doses_missed,
        blood_pressures=result.blood_pressures,
        note_hint=result.note_hint,
        tomorrow=[
            DigestAppointment(title=a.title, starts_at=a.starts_at.astimezone(VIETNAM).isoformat())
            for a in result.tomorrow
        ],
        text=result.text,
    )

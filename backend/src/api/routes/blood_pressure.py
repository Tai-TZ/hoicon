"""Sổ huyết áp đo ở nhà. Các mốc và nguồn: src/services/blood_pressure.py."""

from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import AuthDep, ContainerDep, SessionDep, limit_auth
from src.core.clock import utcnow
from src.db.models import Member
from src.schemas.common import Id
from src.services import blood_pressure
from src.services.blood_pressure import Entry, Level, Reading
from src.services.families import Auth

router = APIRouter(prefix="/blood-pressure", tags=["huyết áp"])
NOT_FOUND = "Không thấy lần đo này."
MAX_DELAY_SECONDS = 30 * 24 * 3600


class EntryIn(BaseModel):
    reading: Reading
    # Máy bố mẹ: bỏ trống. Người con nhập hộ thì phải nói rõ đo cho ai.
    member_id: Id | None = None
    client_request_id: Annotated[str, StringConstraints(min_length=8, max_length=64)]
    # Máy mất mạng thì gửi sau: đo cách đây bao nhiêu giây. Không nhận giờ của máy vì đồng hồ máy có thể sai.
    seconds_ago: Annotated[int, Field(ge=0, le=MAX_DELAY_SECONDS)] = 0


class EntryOut(BaseModel):
    id: str
    member_id: str
    reading: Reading
    level: Level
    measured_at: datetime

    @classmethod
    def of(cls, entry: Entry) -> "EntryOut":
        return cls(
            id=entry.row.id,
            member_id=entry.row.member_id,
            reading=entry.reading,
            level=entry.level,
            measured_at=entry.row.measured_at,
        )


class EntriesOut(BaseModel):
    entries: list[EntryOut]


async def _parent(session: AsyncSession, auth: Auth, member_id: str | None) -> Member:
    if not auth.is_child:
        # Máy bố mẹ chỉ ghi cho chính mình, bỏ qua member_id gửi lên.
        return auth.member
    member = await session.get(Member, member_id) if member_id else None
    if member is None or member.family_id != auth.family.id or member.role != "parent":
        raise HTTPException(status_code=404, detail="Không thấy người này trong gia đình.")
    return member


async def _entry(session: AsyncSession, auth: Auth, container: ContainerDep, entry_id: str) -> Entry:
    entry = await blood_pressure.find(session, auth.family.id, entry_id, container.cipher)
    # Máy bố mẹ chỉ sửa được lần đo của chính mình.
    if entry is None or (not auth.is_child and entry.row.member_id != auth.member.id):
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return entry


@router.post("", response_model=EntryOut, dependencies=[limit_auth("blood-pressure", 30, 3600)])
async def add(body: EntryIn, auth: AuthDep, session: SessionDep, container: ContainerDep) -> EntryOut:
    """Ghi một lần đo. Rất cao thì báo mọi người con ngay."""
    parent = await _parent(session, auth, body.member_id)
    # Dấu hiệu nguy hiểm chỉ ghi qua /symptoms, để lúc nào cũng báo con.
    reading = body.reading.model_copy(update={"symptoms": False})
    now = utcnow()
    measured_at = now - timedelta(seconds=body.seconds_ago)
    entry = await blood_pressure.record(
        session, auth.family, parent, reading, body.client_request_id, container.cipher, now, measured_at
    )
    container.dispatcher.wake()
    return EntryOut.of(entry)


@router.get("", response_model=EntriesOut)
async def history(
    auth: AuthDep,
    session: SessionDep,
    container: ContainerDep,
    days: Annotated[int, Query(ge=1, le=365)] = 30,
) -> EntriesOut:
    """Các lần đo `days` ngày gần nhất, mới nhất trước. Máy bố mẹ chỉ thấy số của chính mình."""
    member_id = None if auth.is_child else auth.member.id
    since = utcnow() - timedelta(days=days)
    entries = await blood_pressure.entries_since(session, auth.family.id, since, container.cipher, member_id)
    return EntriesOut(entries=[EntryOut.of(e) for e in entries])


@router.post("/{entry_id}/symptoms", response_model=EntryOut)
async def symptoms(entry_id: str, auth: AuthDep, session: SessionDep, container: ContainerDep) -> EntryOut:
    """Bố mẹ bấm "Có dấu hiệu" sau một lần đo rất cao: báo khẩn mọi người con."""
    if auth.is_child:
        raise HTTPException(status_code=403, detail="Việc này chỉ bấm trên máy của bố mẹ.")
    entry = await _entry(session, auth, container, entry_id)
    entry = await blood_pressure.report_symptoms(session, auth.family, auth.member, entry, container.cipher, utcnow())
    container.dispatcher.wake()
    return EntryOut.of(entry)


@router.delete("/{entry_id}", status_code=204)
async def remove(entry_id: str, auth: AuthDep, session: SessionDep, container: ContainerDep) -> Response:
    """Xoá một lần đo nhập nhầm."""
    entry = await _entry(session, auth, container, entry_id)
    await session.delete(entry.row)
    await session.commit()
    return Response(status_code=204)

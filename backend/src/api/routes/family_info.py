"""Thông tin gia đình do người con ghi: hồ sơ của bố mẹ (mã hoá), danh bạ tin cậy, lịch hẹn."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep
from src.core.clock import utcnow
from src.db.models import Appointment, FamilyContact, Member
from src.schemas.family_info import (
    AppointmentIn,
    AppointmentOut,
    AppointmentsOut,
    ContactIn,
    ContactOut,
    ContactsOut,
    ReviewIn,
    StaleItemOut,
    StaleOut,
)
from src.services import family_info, info_review
from src.services.families import Auth, family_members
from src.services.family_info import Profile

router = APIRouter(tags=["thông tin gia đình"])


async def _member(session, auth: Auth, member_id: str) -> Member:
    member = await session.get(Member, member_id)
    if member is None or member.family_id != auth.family.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy người này trong gia đình.")
    return member


# ---------------------------------------------------------------- hồ sơ


@router.get("/members/{member_id}/profile", response_model=Profile)
async def get_profile(member_id: str, auth: AuthDep, session: SessionDep, container: ContainerDep) -> Profile:
    return family_info.load_profile(await _member(session, auth, member_id), container.cipher)


@router.put("/members/{member_id}/profile", response_model=Profile)
async def put_profile(
    member_id: str, body: Profile, auth: AuthDep, session: SessionDep, container: ContainerDep
) -> Profile:
    """Người con ghi hồ sơ cho bố mẹ (hoặc mỗi người tự ghi cho mình). Lưu mã hoá vì là dữ liệu sức khoẻ."""
    member = await _member(session, auth, member_id)
    if member.id != auth.member.id and not auth.is_child:
        raise HTTPException(status_code=403, detail="Việc này chỉ người con làm được.")
    cleaned = body.model_copy(update={k: v.strip() for k, v in body.model_dump().items() if isinstance(v, str)})
    saved = family_info.save_profile(member, cleaned, container.cipher)
    await session.commit()
    return saved


# ---------------------------------------------------------------- danh bạ tin cậy


async def _contact(session, auth: Auth, contact_id: str) -> FamilyContact:
    contact = await session.get(FamilyContact, contact_id)
    if contact is None or contact.family_id != auth.family.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy người này trong danh bạ.")
    return contact


@router.get("/contacts", response_model=ContactsOut)
async def list_contacts(auth: AuthDep, session: SessionDep) -> ContactsOut:
    return ContactsOut(contacts=[ContactOut.of(c) for c in await family_info.contacts_of(session, auth.family.id)])


@router.post("/contacts", status_code=201, response_model=ContactOut)
async def create_contact(body: ContactIn, auth: ChildDep, session: SessionDep) -> ContactOut:
    existing = await family_info.contacts_of(session, auth.family.id)
    if len(existing) >= 100:
        raise HTTPException(status_code=409, detail="Danh bạ đã đủ 100 người.")
    now = utcnow()
    position = body.position if body.position is not None else len(existing)
    data = body.model_dump(exclude={"position"})
    contact = FamilyContact(family_id=auth.family.id, position=position, created_at=now, updated_at=now, **data)
    session.add(contact)
    await session.commit()
    return ContactOut.of(contact)


@router.put("/contacts/{contact_id}", response_model=ContactOut)
async def update_contact(contact_id: str, body: ContactIn, auth: ChildDep, session: SessionDep) -> ContactOut:
    contact = await _contact(session, auth, contact_id)
    for key, value in body.model_dump(exclude={"position"}).items():
        setattr(contact, key, value)
    if body.position is not None:
        # Chuyển tới vị trí mới rồi đánh số lại cả danh bạ, để thứ tự luôn liền mạch 0, 1, 2…
        ordered = [c for c in await family_info.contacts_of(session, auth.family.id) if c.id != contact.id]
        ordered.insert(min(body.position, len(ordered)), contact)
        for index, item in enumerate(ordered):
            item.position = index
    contact.updated_at = utcnow()
    await session.commit()
    return ContactOut.of(contact)


@router.delete("/contacts/{contact_id}", status_code=204)
async def delete_contact(contact_id: str, auth: ChildDep, session: SessionDep) -> Response:
    await session.delete(await _contact(session, auth, contact_id))
    await session.commit()
    return Response(status_code=204)


# ---------------------------------------------------------------- lịch hẹn


async def _appointment(session, auth: Auth, appointment_id: str) -> Appointment:
    appointment = await session.get(Appointment, appointment_id)
    if appointment is None or appointment.family_id != auth.family.id:
        raise HTTPException(status_code=404, detail="Không tìm thấy lịch hẹn này.")
    return appointment


async def _names(session, family_id: str) -> dict[str, str]:
    return {m.id: m.display_name for m in await family_members(session, family_id)}


async def _check_member(session, auth: Auth, member_id: str | None) -> None:
    if member_id:
        await _member(session, auth, member_id)


@router.get("/appointments", response_model=AppointmentsOut)
async def list_appointments(
    auth: AuthDep, session: SessionDep, days: Annotated[int, Query(ge=1, le=366)] = 60
) -> AppointmentsOut:
    """Lịch hẹn từ hôm qua tới `days` ngày tới. Máy bố mẹ đặt nhắc theo danh sách này."""
    now = utcnow()
    found = await family_info.appointments_between(
        session, auth.family.id, now - timedelta(days=1), now + timedelta(days=days)
    )
    names = await _names(session, auth.family.id)
    return AppointmentsOut(appointments=[AppointmentOut.of(a, names) for a in found])


@router.post("/appointments", status_code=201, response_model=AppointmentOut)
async def create_appointment(body: AppointmentIn, auth: ChildDep, session: SessionDep) -> AppointmentOut:
    await _check_member(session, auth, body.member_id)
    appointment = Appointment(family_id=auth.family.id, created_by=auth.member.id, **body.model_dump())
    session.add(appointment)
    await session.commit()
    return AppointmentOut.of(appointment, await _names(session, auth.family.id))


@router.put("/appointments/{appointment_id}", response_model=AppointmentOut)
async def update_appointment(
    appointment_id: str, body: AppointmentIn, auth: ChildDep, session: SessionDep
) -> AppointmentOut:
    appointment = await _appointment(session, auth, appointment_id)
    await _check_member(session, auth, body.member_id)
    for key, value in body.model_dump().items():
        setattr(appointment, key, value)
    await session.commit()
    return AppointmentOut.of(appointment, await _names(session, auth.family.id))


@router.delete("/appointments/{appointment_id}", status_code=204)
async def delete_appointment(appointment_id: str, auth: ChildDep, session: SessionDep) -> Response:
    await session.delete(await _appointment(session, auth, appointment_id))
    await session.commit()
    return Response(status_code=204)


# ---------------------------------------------------------------- xem lại thông tin cũ


@router.get("/info/stale", response_model=StaleOut)
async def stale_info(auth: ChildDep, session: SessionDep) -> StaleOut:
    """Lời dặn, danh bạ, hồ sơ, đơn thuốc quá 6 tháng chưa sửa hay xem lại."""
    items = await info_review.stale(session, auth.family.id, utcnow())
    return StaleOut(
        items=[StaleItemOut(kind=i.kind, id=i.id, title=i.title, last_checked_at=i.last_checked_at) for i in items]
    )


@router.post("/info/reviews", status_code=204)
async def review_info(body: ReviewIn, auth: ChildDep, session: SessionDep) -> Response:
    """Người con xem lại một thông tin và thấy vẫn đúng. Sai thì sửa thông tin đó (sửa cũng tính là đã xem lại)."""
    await info_review.confirm(session, auth.family.id, auth.member, body.kind, body.id, utcnow())
    await session.commit()
    return Response(status_code=204)

"""Tủ thuốc, lịch uống và xác nhận đã uống. Chỉ thuốc đã được người xác nhận mới vào lịch nhắc."""

from datetime import date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field

from src.api.deps import AuthDep, ChildDep, SessionDep, limit_auth
from src.core.clock import utcnow
from src.db.models import DoseLog, Event, Prescription
from src.schemas.prescription import (
    ConfirmOut,
    ConfirmRequest,
    MedicationOut,
    MedicationsOut,
    PrescriptionIn,
    PrescriptionOut,
    PrescriptionsOut,
    ScheduleItem,
)
from src.services import doses, prescriptions
from src.services import events as event_queries
from src.services.families import Auth, family_members

router = APIRouter(tags=["tủ thuốc"])

NOT_FOUND = "Không tìm thấy đơn thuốc này."


async def _prescription(session, auth: Auth, prescription_id: str) -> Prescription:
    found = await prescriptions.get(session, auth.family.id, prescription_id)
    if found is None or found.status == "archived":
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return found


async def _event(session, auth: Auth, event_id: str | None) -> Event | None:
    if not event_id:
        return None
    if (event := await event_queries.get(session, auth.family.id, event_id)) is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi này.")
    return event


async def _check_owner(session, auth: Auth, member_id: str) -> str:
    if not any(m.id == member_id and m.role == "parent" for m in await family_members(session, auth.family.id)):
        raise HTTPException(status_code=404, detail="Không tìm thấy người uống thuốc này trong gia đình.")
    return member_id


@router.get("/prescriptions", response_model=PrescriptionsOut)
async def list_prescriptions(
    auth: AuthDep, session: SessionDep, status: Literal["pending", "confirmed", "archived"] | None = None
) -> PrescriptionsOut:
    statuses = [status] if status else ["pending", "confirmed"]
    found = await prescriptions.list_for_family(session, auth.family.id, statuses)
    return PrescriptionsOut(prescriptions=[PrescriptionOut.of(p) for p in found])


@router.post("/prescriptions", status_code=201, response_model=PrescriptionOut)
async def create_prescription(body: PrescriptionIn, auth: ChildDep, session: SessionDep) -> PrescriptionOut:
    """Người con nhập đơn thuốc (thường nhìn ảnh bố mẹ gửi). Coi như đã xác nhận, vào lịch nhắc ngay."""
    event = await _event(session, auth, body.event_id)
    if body.member_id:
        owner = await _check_owner(session, auth, body.member_id)
    else:
        members = await family_members(session, auth.family.id)
        asker = next((m for m in members if event and m.id == event.asked_by), None)
        owner = prescriptions.owner_for(members, asker)
    created = prescriptions.create_manual(
        auth.family.id, auth.member.id, owner, body.title, body.event_id, [item.to_input() for item in body.items]
    )
    session.add(created)
    await session.commit()
    return PrescriptionOut.of(created)


@router.put("/prescriptions/{prescription_id}", response_model=PrescriptionOut)
async def update_prescription(
    prescription_id: str, body: PrescriptionIn, auth: ChildDep, session: SessionDep
) -> PrescriptionOut:
    found = await _prescription(session, auth, prescription_id)
    if body.member_id:
        found.member_id = await _check_owner(session, auth, body.member_id)
    prescriptions.replace_items(found, body.title, [item.to_input() for item in body.items])
    await session.commit()
    return PrescriptionOut.of(found)


@router.delete("/prescriptions/{prescription_id}", status_code=204)
async def archive_prescription(prescription_id: str, auth: ChildDep, session: SessionDep) -> Response:
    found = await _prescription(session, auth, prescription_id)
    found.status = "archived"
    await session.commit()
    return Response(status_code=204)


@router.post("/prescriptions/{prescription_id}/confirm", response_model=ConfirmOut)
async def confirm_prescription(
    prescription_id: str, body: ConfirmRequest, auth: AuthDep, session: SessionDep
) -> ConfirmOut:
    """Bố mẹ trả lời các câu Đúng/Không phải về chỗ đọc chưa chắc; trả lịch uống."""
    found = await _prescription(session, auth, prescription_id)
    if body.member_id:
        found.member_id = await _check_owner(session, auth, body.member_id)
    needs_child = prescriptions.confirm(found, body.answers)
    await session.commit()
    schedule = [ScheduleItem(drug=i.drug, dose=i.dose, times=i.times) for i in found.items if not i.needs_review]
    return ConfirmOut(prescription=PrescriptionOut.of(found), schedule=schedule, needs_child=needs_child)


@router.get("/medications", response_model=MedicationsOut)
async def medications(auth: AuthDep, session: SessionDep) -> MedicationsOut:
    """Thuốc đang uống (đã xác nhận, có giờ). Máy bố mẹ đặt nhắc hằng ngày theo danh sách này, nên chỉ nhận thuốc
    của chính người đó và thuốc chưa rõ của ai (`member_id` null)."""
    confirmed = await prescriptions.list_for_family(session, auth.family.id, ["confirmed"])
    if auth.member.role == "parent":
        confirmed = [p for p in confirmed if prescriptions.is_for(p, auth.member.id)]
    return MedicationsOut(
        items=[
            MedicationOut(
                drug=item.drug,
                dose=item.dose,
                times=item.times,
                note=item.note,
                member_id=p.member_id,
                prescription_id=p.id,
                prescription_title=p.title,
            )
            for p in confirmed
            for item in p.items
            if not item.needs_review and item.times
        ]
    )


# ---------------------------------------------------------------- xác nhận đã uống


class DoseIn(BaseModel):
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$", description="Giờ uống (giờ Việt Nam), ví dụ 07:00")
    day: date | None = Field(default=None, description="Mặc định hôm nay; được ghi cho hôm qua (thuốc tối muộn)")


class DoseOut(BaseModel):
    member_id: str | None
    day: date
    time: str
    status: Literal["taken", "missed"]
    recorded_at: datetime | None

    @classmethod
    def of(cls, log: DoseLog) -> "DoseOut":
        return cls(member_id=log.member_id, day=log.day, time=log.time, status=log.status, recorded_at=log.recorded_at)


class DoseSlotOut(BaseModel):
    member_id: str
    time: str
    drugs: list[str]
    # due: đã tới giờ, chưa bấm; upcoming: chưa tới giờ; missed: quá hạn chờ mà chưa bấm.
    status: Literal["taken", "missed", "due", "upcoming"]
    recorded_at: datetime | None


class DosesTodayOut(BaseModel):
    day: date
    slots: list[DoseSlotOut]


class DosesOut(BaseModel):
    doses: list[DoseOut]


@router.post("/doses", response_model=DoseOut, dependencies=[limit_auth("dose", 60, 3600)])
async def take_dose(body: DoseIn, auth: AuthDep, session: SessionDep) -> DoseOut:
    """Bố mẹ bấm "Đã uống" cho một giờ uống (từ lời nhắc hoặc màn hình Thuốc hôm nay)."""
    if auth.member.role != "parent":
        raise HTTPException(status_code=403, detail="Chỉ máy của bố mẹ mới ghi được đã uống thuốc.")
    log = await doses.record_taken(session, auth.family, auth.member, body.time, body.day, utcnow())
    await session.commit()
    return DoseOut.of(log)


@router.get("/doses/today", response_model=DosesTodayOut)
async def doses_today(auth: AuthDep, session: SessionDep) -> DosesTodayOut:
    """Các giờ uống hôm nay và trạng thái từng giờ. Máy bố mẹ chỉ thấy của mình, máy con thấy của từng người."""
    if auth.member.role == "parent":
        people = [auth.member.id]
    else:
        people = [m.id for m in await family_members(session, auth.family.id) if m.role == "parent"]
    day, slots = await doses.today(session, auth.family.id, people, utcnow())
    return DosesTodayOut(
        day=day,
        slots=[DoseSlotOut.model_validate(s, from_attributes=True) for s in slots],
    )


@router.get("/doses", response_model=DosesOut)
async def list_doses(auth: AuthDep, session: SessionDep, days: Annotated[int, Query(ge=1, le=90)] = 7) -> DosesOut:
    """Các lần đã ghi trong `days` ngày gần nhất (hôm nay là ngày đầu), mới nhất trước."""
    today = doses.vietnam_day(utcnow())
    found = await doses.logs_between(session, auth.family.id, today - timedelta(days=days - 1), today)
    return DosesOut(doses=[DoseOut.of(log) for log in found])

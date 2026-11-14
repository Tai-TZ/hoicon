"""Tủ thuốc và lịch uống. Chỉ thuốc đã được người xác nhận mới vào lịch nhắc."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Response

from src.api.deps import AuthDep, ChildDep, SessionDep
from src.db.models import Prescription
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
from src.services import events as event_queries
from src.services import prescriptions
from src.services.families import Auth

router = APIRouter(tags=["tủ thuốc"])

NOT_FOUND = "Không tìm thấy đơn thuốc này."


async def _prescription(session, auth: Auth, prescription_id: str) -> Prescription:
    found = await prescriptions.get(session, auth.family.id, prescription_id)
    if found is None or found.status == "archived":
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return found


async def _check_event(session, auth: Auth, event_id: str | None) -> None:
    if event_id and await event_queries.get(session, auth.family.id, event_id) is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi này.")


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
    await _check_event(session, auth, body.event_id)
    created = prescriptions.create_manual(
        auth.family.id, auth.member.id, body.title, body.event_id, [item.to_input() for item in body.items]
    )
    session.add(created)
    await session.commit()
    return PrescriptionOut.of(created)


@router.put("/prescriptions/{prescription_id}", response_model=PrescriptionOut)
async def update_prescription(
    prescription_id: str, body: PrescriptionIn, auth: ChildDep, session: SessionDep
) -> PrescriptionOut:
    found = await _prescription(session, auth, prescription_id)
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
    needs_child = prescriptions.confirm(found, body.answers)
    await session.commit()
    schedule = [ScheduleItem(drug=i.drug, dose=i.dose, times=i.times) for i in found.items if not i.needs_review]
    return ConfirmOut(prescription=PrescriptionOut.of(found), schedule=schedule, needs_child=needs_child)


@router.get("/medications", response_model=MedicationsOut)
async def medications(auth: AuthDep, session: SessionDep) -> MedicationsOut:
    """Thuốc đang uống (đã xác nhận, có giờ). Máy bố mẹ đặt nhắc hằng ngày theo danh sách này."""
    confirmed = await prescriptions.list_for_family(session, auth.family.id, ["confirmed"])
    return MedicationsOut(
        items=[
            MedicationOut(
                drug=item.drug,
                dose=item.dose,
                times=item.times,
                note=item.note,
                prescription_id=p.id,
                prescription_title=p.title,
            )
            for p in confirmed
            for item in p.items
            if not item.needs_review and item.times
        ]
    )

"""Tủ thuốc: đơn đọc từ ảnh (chờ xác nhận) hoặc người con nhập tay (đã xác nhận). Chỉ thuốc đã xác nhận mới nhắc."""

import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import utcnow
from src.db.models import Event, Member, Prescription, PrescriptionItem
from src.services.analysis.result import Analysis

_TIME = re.compile(r"(\d{1,2})[:hH.](\d{2})")
MAX_ITEMS = 20
MAX_QUESTIONS = 3
YES = "Đúng"


@dataclass(frozen=True)
class ItemInput:
    drug: str
    dose: str
    times: list[str]
    note: str


def clean_times(times: list[str]) -> list[str]:
    """ "7:00", "7h00", "07.00" -> "07:00". Bỏ giờ không hợp lệ, bỏ trùng, xếp theo giờ."""
    result = set()
    for raw in times:
        match = _TIME.fullmatch(raw.strip())
        if match and int(match[1]) < 24 and int(match[2]) < 60:
            result.add(f"{int(match[1]):02d}:{match[2]}")
    return sorted(result)


def _items(inputs: list[ItemInput]) -> list[PrescriptionItem]:
    return [
        PrescriptionItem(
            position=i, drug=item.drug[:200], dose=item.dose[:100], times=clean_times(item.times), note=item.note[:300]
        )
        for i, item in enumerate(inputs[:MAX_ITEMS])
    ]


def owner_for(members: list[Member], asker: Member | None = None) -> str | None:
    """Đơn chưa nói của ai: của bố mẹ đã chụp, hoặc của người bố mẹ duy nhất. Không rõ thì None, không đoán."""
    if asker is not None and asker.role == "parent":
        return asker.id
    parents = [m.id for m in members if m.role == "parent"]
    return parents[0] if len(parents) == 1 else None


def from_analysis(event: Event, analysis: Analysis, member_id: str | None, owner: str | None) -> Prescription | None:
    if analysis.kind != "prescription" or not analysis.prescription_items:
        return None
    items = _items([ItemInput(i.drug, i.dose, i.times, i.note) for i in analysis.prescription_items])
    questions = [
        {"id": f"q{n + 1}", "text": q.text[:300], "item_index": q.item_index}
        for n, q in enumerate(q for q in analysis.prescription_questions if 0 <= q.item_index < len(items))
    ][:MAX_QUESTIONS]
    return Prescription(
        family_id=event.family_id,
        event_id=event.id,
        created_by=member_id,
        member_id=owner,
        title=analysis.title[:200],
        status="pending",
        source="ai",
        questions=questions,
        items=items,
    )


def create_manual(
    family_id: str, member_id: str, owner: str | None, title: str, event_id: str | None, inputs: list[ItemInput]
) -> Prescription:
    """Người con nhập tay (thường nhìn ảnh đơn bố mẹ gửi): người thật đã kiểm tra nên coi như đã xác nhận."""
    return Prescription(
        family_id=family_id,
        event_id=event_id,
        created_by=member_id,
        member_id=owner,
        title=title,
        status="confirmed",
        source="manual",
        questions=[],
        items=_items(inputs),
        confirmed_at=utcnow(),
    )


def replace_items(prescription: Prescription, title: str, inputs: list[ItemInput]) -> None:
    prescription.title = title
    prescription.items = _items(inputs)
    prescription.questions = []
    prescription.status = "confirmed"
    prescription.confirmed_at = utcnow()


def confirm(prescription: Prescription, answers: dict[str, str]) -> list[str]:
    """Bố mẹ trả lời các câu Đúng/Không phải. Thuốc trả lời "Không phải" chờ người con hoặc bác sĩ xem lại.
    Trả tên các thuốc cần xem lại."""
    unsure = {q["item_index"] for q in prescription.questions if answers.get(q["id"], YES) != YES}
    for item in prescription.items:
        item.needs_review = item.position in unsure
    prescription.status = "confirmed"
    prescription.confirmed_at = utcnow()
    return [item.drug for item in prescription.items if item.needs_review]


def is_for(prescription: Prescription, member_id: str) -> bool:
    """Đơn của người này, hoặc chưa rõ của ai (vẫn hiện để không ai lỡ thuốc, cho tới khi người con chọn)."""
    return prescription.member_id in (None, member_id)


async def get(session: AsyncSession, family_id: str, prescription_id: str) -> Prescription | None:
    return await session.scalar(
        select(Prescription).where(Prescription.id == prescription_id, Prescription.family_id == family_id)
    )


async def list_for_family(session: AsyncSession, family_id: str, statuses: list[str]) -> list[Prescription]:
    rows = await session.scalars(
        select(Prescription)
        .where(Prescription.family_id == family_id, Prescription.status.in_(statuses))
        .order_by(Prescription.created_at.desc())
    )
    return list(rows)

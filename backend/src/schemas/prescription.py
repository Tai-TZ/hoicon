from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from src.db.models import Prescription
from src.schemas.common import Id
from src.services.prescriptions import ItemInput

Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class PrescriptionItemOut(BaseModel):
    id: str
    drug: str
    dose: str
    times: list[str]
    note: str
    needs_review: bool


class PrescriptionQuestionOut(BaseModel):
    id: str
    text: str
    options: list[str] = Field(default_factory=lambda: ["Đúng", "Không phải"])
    item_index: int


class PrescriptionOut(BaseModel):
    id: str
    event_id: str | None
    member_id: str | None = Field(description="Bố hay mẹ uống đơn này; null là chưa rõ, người con cần chọn")
    title: str
    status: Literal["pending", "confirmed", "archived"]
    source: Literal["ai", "manual"]
    items: list[PrescriptionItemOut]
    questions: list[PrescriptionQuestionOut]
    created_at: datetime
    confirmed_at: datetime | None

    @classmethod
    def of(cls, prescription: Prescription) -> "PrescriptionOut":
        return cls(
            id=prescription.id,
            event_id=prescription.event_id,
            member_id=prescription.member_id,
            title=prescription.title,
            status=prescription.status,
            source=prescription.source,
            items=[PrescriptionItemOut.model_validate(item, from_attributes=True) for item in prescription.items],
            questions=[PrescriptionQuestionOut(**q) for q in prescription.questions],
            created_at=prescription.created_at,
            confirmed_at=prescription.confirmed_at,
        )


class PrescriptionsOut(BaseModel):
    prescriptions: list[PrescriptionOut]


class ItemIn(BaseModel):
    drug: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    dose: str = Field(default="", max_length=100)
    times: list[Time] = Field(default_factory=list, max_length=6)
    note: str = Field(default="", max_length=300)

    def to_input(self) -> ItemInput:
        return ItemInput(self.drug, self.dose.strip(), list(self.times), self.note.strip())


class PrescriptionIn(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    event_id: Id | None = None
    # Không gửi: đơn mới thì của người đã chụp hoặc người bố mẹ duy nhất, đơn cũ thì giữ nguyên.
    member_id: Id | None = None
    items: list[ItemIn] = Field(min_length=1, max_length=20)


class ConfirmRequest(BaseModel):
    answers: dict[str, Literal["Đúng", "Không phải"]] = Field(default_factory=dict, max_length=10)
    member_id: Id | None = Field(default=None, description="Bố mẹ chụp hộ đơn của người kia thì chọn lại ở đây")


class ScheduleItem(BaseModel):
    drug: str
    dose: str
    times: list[str]


class ConfirmOut(BaseModel):
    prescription: PrescriptionOut
    schedule: list[ScheduleItem]
    needs_child: list[str] = Field(description="Thuốc chưa chắc, cần người con hoặc bác sĩ xem lại")


class MedicationOut(BaseModel):
    drug: str
    dose: str
    times: list[str]
    note: str
    member_id: str | None
    prescription_id: str
    prescription_title: str


class MedicationsOut(BaseModel):
    items: list[MedicationOut]

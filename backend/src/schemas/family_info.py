from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field, StringConstraints, field_validator

from src.core.clock import VIETNAM
from src.db.models import Appointment, FamilyContact
from src.schemas.common import Id, Phone

Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


def _require_phone(value: str | None) -> str:
    if not value:
        raise ValueError("Cần số điện thoại")
    return value


class ContactIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    relation: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    phone: Annotated[Phone, AfterValidator(_require_phone)]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    emergency: bool = False
    show_on_parent_home: bool = False
    position: int | None = Field(default=None, ge=0, le=1000)


class ContactOut(BaseModel):
    id: str
    name: str
    relation: str
    phone: str
    note: str
    emergency: bool
    show_on_parent_home: bool
    position: int
    created_at: datetime
    updated_at: datetime

    @classmethod
    def of(cls, contact: FamilyContact) -> "ContactOut":
        return cls.model_validate(contact, from_attributes=True)


class ContactsOut(BaseModel):
    contacts: list[ContactOut]


class AppointmentIn(BaseModel):
    member_id: Id | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    place: Short = ""
    starts_at: datetime
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    reminders: list[int] = Field(default_factory=lambda: [1440, 120], max_length=3)

    @field_validator("starts_at")
    @classmethod
    def _vietnam_time(cls, value: datetime) -> datetime:
        # App gửi giờ không kèm múi giờ thì hiểu là giờ Việt Nam. Lưu và trả về theo UTC như mọi mốc thời gian khác.
        return (value.replace(tzinfo=VIETNAM) if value.tzinfo is None else value).astimezone(UTC)

    @field_validator("reminders")
    @classmethod
    def _reminders(cls, value: list[int]) -> list[int]:
        if any(m < 0 or m > 10080 for m in value):
            raise ValueError("Nhắc trước từ 0 phút tới 7 ngày")
        return sorted(set(value), reverse=True)


class AppointmentOut(BaseModel):
    id: str
    member_id: str | None
    title: str
    place: str
    starts_at: datetime
    note: str
    reminders: list[int]
    created_by: str | None
    created_at: datetime

    @classmethod
    def of(cls, appointment: Appointment, names: dict[str, str]) -> "AppointmentOut":
        return cls(
            id=appointment.id,
            member_id=appointment.member_id,
            title=appointment.title,
            place=appointment.place,
            starts_at=appointment.starts_at,
            note=appointment.note,
            reminders=appointment.reminders,
            created_by=names.get(appointment.created_by) if appointment.created_by else None,
            created_at=appointment.created_at,
        )


class AppointmentsOut(BaseModel):
    appointments: list[AppointmentOut]


class StaleItemOut(BaseModel):
    kind: Literal["note", "contact", "profile", "prescription"]
    id: str
    title: str
    last_checked_at: datetime


class StaleOut(BaseModel):
    """Thông tin quá 6 tháng chưa sửa hay xem lại, cũ nhất trước."""

    items: list[StaleItemOut]


class ReviewIn(BaseModel):
    kind: Literal["note", "contact", "profile", "prescription"]
    id: Id

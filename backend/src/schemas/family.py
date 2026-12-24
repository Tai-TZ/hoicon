from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from src.db.models import Family, Member
from src.schemas.common import ChildTitle, Id, Name, ParentTitle, Phone, Platform, Role
from src.services.settings import FamilySettings, MemberSettings

VoiceStatus = Literal["none", "pending", "processing", "ready", "failed"]


class VoiceProposalOut(BaseModel):
    """Đổi giọng đọc người con đề xuất, chờ bố mẹ đồng ý."""

    changes: dict[str, Any]
    summary: str
    proposed_by: str
    proposed_by_name: str
    created_at: datetime


class FamilyOut(BaseModel):
    id: str
    parent_title: ParentTitle
    child_title: ChildTitle
    settings: FamilySettings
    voice_proposal: VoiceProposalOut | None = None
    created_at: datetime

    @classmethod
    def of(cls, family: Family) -> "FamilyOut":
        return cls(
            id=family.id,
            parent_title=family.parent_title,
            child_title=family.child_title,
            settings=FamilySettings.load(family.settings),
            voice_proposal=VoiceProposalOut.model_validate(family.voice_proposal) if family.voice_proposal else None,
            created_at=family.created_at,
        )


class MemberOut(BaseModel):
    id: str
    role: Role
    display_name: str
    title: ParentTitle | None = Field(description="Cách gọi riêng của bố mẹ này; null thì theo cách gọi chung")
    phone: str | None
    telegram_linked: bool
    has_device: bool
    settings: MemberSettings
    voice_status: VoiceStatus
    created_at: datetime

    @classmethod
    def of(cls, member: Member, has_device: bool, voice_status: str = "none") -> "MemberOut":
        return cls(
            id=member.id,
            role=member.role,
            display_name=member.display_name,
            title=member.title,
            phone=member.phone,
            telegram_linked=member.telegram_chat_id is not None,
            has_device=has_device,
            settings=MemberSettings.load(member.settings),
            voice_status=voice_status,
            created_at=member.created_at,
        )


class SessionOut(BaseModel):
    token: str = Field(description="Mã đăng nhập của máy này. Chỉ trả một lần; lưu trong SecureStore.")
    member: MemberOut
    family: FamilyOut


class MeOut(BaseModel):
    member: MemberOut
    family: FamilyOut
    members: list[MemberOut]


class CreateFamilyRequest(BaseModel):
    child_name: Name
    parent_title: ParentTitle
    child_title: ChildTitle = "con"
    parent_name: str = Field(default="", max_length=50)
    child_phone: Phone = None
    parent_phone: Phone = None
    platform: Platform = "ios"
    accept_privacy: bool

    @field_validator("accept_privacy")
    @classmethod
    def _must_accept(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Cần đồng ý với chính sách quyền riêng tư")
        return value


class PairRequest(BaseModel):
    code: str = Field(pattern=r"^\d{6}$")
    platform: Platform = "ios"


class UpdateFamilyRequest(BaseModel):
    parent_title: ParentTitle | None = None
    child_title: ChildTitle | None = None


class CreateMemberRequest(BaseModel):
    role: Role
    display_name: Name
    # Không gửi thì lấy cách gọi trong tên ("Bố", "Ông Tư"), không có nữa thì theo cách gọi chung.
    title: ParentTitle | None = None
    phone: Phone = None


class UpdateMemberRequest(BaseModel):
    display_name: Name | None = None
    # Chỉ dùng cho bố mẹ. Gửi null để theo cách gọi chung.
    title: ParentTitle | None = None
    # Gửi null để xoá số; không gửi trường này thì giữ nguyên.
    phone: Phone = None


class PairingCodeRequest(BaseModel):
    member_id: Id


class PairingCodeOut(BaseModel):
    code: str
    member_id: str
    expires_at: datetime


class PushTokenRequest(BaseModel):
    push_token: str | None = Field(default=None, max_length=255, pattern=r"^Expo(nent)?PushToken\[[^\]]+\]$")


class TelegramLinkOut(BaseModel):
    url: str
    expires_at: datetime

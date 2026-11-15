"""Gia đình, thành viên, ghép máy. Người con quản lý; bố mẹ chỉ cần nhập mã 6 số một lần."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import ValidationError

from src.api.deps import TOO_FAST, AuthDep, ChildDep, ContainerDep, SessionDep, limit_ip
from src.core.errors import AppError
from src.db.models import Family, Member
from src.schemas.family import (
    CreateFamilyRequest,
    CreateMemberRequest,
    FamilyOut,
    MemberOut,
    MeOut,
    PairingCodeOut,
    PairingCodeRequest,
    PairRequest,
    PushTokenRequest,
    SessionOut,
    UpdateFamilyRequest,
    UpdateMemberRequest,
)
from src.services import families
from src.services.alerts import enqueue_device_joined
from src.services.families import Auth, family_members, members_with_devices, titles_for, voice_statuses
from src.services.settings import FamilySettings, FamilySettingsPatch, MemberSettings, MemberSettingsPatch
from src.services.voice import profiles as voice_profiles

router = APIRouter(tags=["gia đình"])

NOT_FOUND_MEMBER = "Không tìm thấy người này trong gia đình."


async def _member_in_family(session, auth: Auth, member_id: str) -> Member:
    member = await session.get(Member, member_id)
    # Thành viên gia đình khác trả 404 như không tồn tại, để không dò được mã của người khác.
    if member is None or member.family_id != auth.family.id:
        raise HTTPException(status_code=404, detail=NOT_FOUND_MEMBER)
    return member


@router.post("/families", status_code=201, response_model=SessionOut, dependencies=[limit_ip("signup", 30, 3600)])
async def create_family(body: CreateFamilyRequest, session: SessionDep) -> SessionOut:
    """Người con tạo gia đình trên máy mình. Trả mã đăng nhập cho máy này."""
    token, child, family = await families.create_family(
        session,
        parent_title=body.parent_title,
        child_title=body.child_title,
        child_name=body.child_name,
        child_phone=body.child_phone,
        parent_name=body.parent_name.strip() or body.parent_title,
        parent_phone=body.parent_phone,
        platform=body.platform,
    )
    await session.commit()
    return SessionOut(token=token, member=MemberOut.of(child, True), family=FamilyOut.of(family))


# Chống dò mã 6 số: chỉ đếm lần nhập SAI, để cả câu lạc bộ dùng chung wifi (chung IP) vẫn ghép máy được.
PAIR_WINDOW_SECONDS = 600
PAIR_FAILURES_PER_IP = 10
# Trần chung cho mọi IP: kẻ dò mã bằng nhiều IP cũng chỉ thử được vài trăm lần trong thời gian một mã còn hạn.
PAIR_FAILURES_TOTAL = 300


@router.post("/pair", response_model=SessionOut)
async def pair(body: PairRequest, request: Request, session: SessionDep, container: ContainerDep) -> SessionOut:
    """Máy mới nhập mã 6 số do người con tạo. Mã dùng một lần, hết hạn sau vài phút."""
    limiter = container.rate_limiter
    ip = request.client.host if request.client else "unknown"
    keys = ((f"pair-fail:ip:{ip}", PAIR_FAILURES_PER_IP), ("pair-fail:all", PAIR_FAILURES_TOTAL))
    for key, limit in keys:
        if (retry := limiter.blocked(key, limit, PAIR_WINDOW_SECONDS)) is not None:
            raise HTTPException(status_code=429, detail=TOO_FAST, headers={"Retry-After": str(int(retry))})

    pairing = await families.consume_code(session, container.settings.secret_key, body.code, "device")
    member = await session.get(Member, pairing.member_id) if pairing else None
    if member is None:
        for key, limit in keys:
            limiter.hit(key, limit, PAIR_WINDOW_SECONDS)
        raise AppError(400, "Mã chưa đúng hoặc đã hết hạn. Nhờ con tạo mã mới nhé.")
    family = await session.get(Family, member.family_id)
    token = await families.add_device(session, member, body.platform)
    members = await family_members(session, family.id)
    session.add_all(enqueue_device_joined(member, members, titles_for(family, members)))
    await session.commit()
    container.dispatcher.wake()
    return SessionOut(token=token, member=MemberOut.of(member, True), family=FamilyOut.of(family))


@router.get("/me", response_model=MeOut)
async def me(auth: AuthDep, session: SessionDep) -> MeOut:
    members = await family_members(session, auth.family.id)
    ids = [m.id for m in members]
    paired = await members_with_devices(session, ids)
    voices = await voice_statuses(session, ids)
    return MeOut(
        member=MemberOut.of(auth.member, True, voices.get(auth.member.id, "none")),
        family=FamilyOut.of(auth.family),
        members=[MemberOut.of(m, m.id in paired, voices.get(m.id, "none")) for m in members],
    )


@router.patch("/family/settings", response_model=FamilyOut)
async def update_family_settings(
    body: FamilySettingsPatch, auth: ChildDep, session: SessionDep, container: ContainerDep
) -> FamilyOut:
    """Người con chỉnh máy bố mẹ từ xa: giọng đọc, tốc độ đọc, cỡ chữ, có chuyển câu chưa trả lời được không."""
    current = FamilySettings.load(auth.family.settings)
    changes = body.model_dump(exclude_unset=True)
    try:
        updated = FamilySettings.model_validate({**current.model_dump(), **changes})
    except ValidationError as e:
        raise AppError(422, e.errors()[0]["msg"].removeprefix("Value error, ")) from None
    if updated.natural_voice and not await container.voice.is_natural_voice(updated.natural_voice):
        raise AppError(422, "Không có giọng này trong danh sách giọng của máy chủ.")
    if updated.voice == "child":
        member_id = updated.child_voice_member_id
        voices = await voice_statuses(session, [member_id] if member_id else [])
        if not member_id or voices.get(member_id) != "ready":
            raise AppError(422, "Người con này chưa có giọng sẵn sàng. Thu giọng trong Cài đặt trước nhé.")
    auth.family.settings = updated.model_dump()
    await session.commit()
    return FamilyOut.of(auth.family)


@router.patch("/members/me/settings", response_model=MemberOut)
async def update_my_settings(body: MemberSettingsPatch, auth: AuthDep, session: SessionDep) -> MemberOut:
    """Cài đặt riêng: giờ yên tĩnh (thông báo không khẩn chờ tới hết giờ; Đỏ và câu trả lời vẫn tới ngay),
    bản tin buổi tối. Chỉ đổi những trường gửi lên."""
    current = MemberSettings.load(auth.member.settings)
    try:
        updated = MemberSettings.model_validate({**current.model_dump(), **body.model_dump(exclude_unset=True)})
    except ValidationError as e:
        raise AppError(422, e.errors()[0]["msg"].removeprefix("Value error, ")) from None
    auth.member.settings = updated.model_dump()
    await session.commit()
    voices = await voice_statuses(session, [auth.member.id])
    return MemberOut.of(auth.member, True, voices.get(auth.member.id, "none"))


@router.patch("/family", response_model=FamilyOut)
async def update_family(body: UpdateFamilyRequest, auth: ChildDep, session: SessionDep) -> FamilyOut:
    # Đối tượng của auth nằm sẵn trong phiên này (get_auth dùng chung phiên của request).
    family = auth.family
    if body.parent_title:
        family.parent_title = body.parent_title
    if body.child_title:
        family.child_title = body.child_title
    await session.commit()
    return FamilyOut.of(family)


@router.delete("/family", status_code=204)
async def delete_family(auth: ChildDep, session: SessionDep, container: ContainerDep) -> Response:
    """Xoá hẳn gia đình và mọi dữ liệu (câu hỏi, ảnh, đơn thuốc, câu trả lời). Mọi máy bị đăng xuất."""
    await families.delete_family(session, container.storage, auth.family, container.voice.clone)
    await session.commit()
    return Response(status_code=204)


@router.post("/members", status_code=201, response_model=MemberOut)
async def add_member(body: CreateMemberRequest, auth: ChildDep, session: SessionDep) -> MemberOut:
    member = Member(family_id=auth.family.id, role=body.role, display_name=body.display_name, phone=body.phone)
    session.add(member)
    await session.commit()
    return MemberOut.of(member, False)


@router.patch("/members/{member_id}", response_model=MemberOut)
async def update_member(member_id: str, body: UpdateMemberRequest, auth: AuthDep, session: SessionDep) -> MemberOut:
    member = await _member_in_family(session, auth, member_id)
    if member.id != auth.member.id and not auth.is_child:
        raise HTTPException(status_code=403, detail="Việc này chỉ người con làm được.")
    if body.display_name is not None:
        member.display_name = body.display_name
    if "phone" in body.model_fields_set:
        member.phone = body.phone
    await session.commit()
    paired = await members_with_devices(session, [member.id])
    return MemberOut.of(member, member.id in paired)


@router.delete("/members/{member_id}", status_code=204)
async def remove_member(member_id: str, auth: ChildDep, session: SessionDep, container: ContainerDep) -> Response:
    member = await _member_in_family(session, auth, member_id)
    if member.role == "child":
        children = [m for m in await family_members(session, auth.family.id) if m.role == "child"]
        if len(children) <= 1:
            raise AppError(409, "Gia đình cần ít nhất một người con. Muốn xoá hết thì dùng Xoá gia đình.")
    if profile := await voice_profiles.get_profile(session, member.id):
        await voice_profiles.delete_profile(session, container.storage, container.voice.clone, profile)
    await session.delete(member)
    await session.commit()
    return Response(status_code=204)


@router.post("/pairing-codes", status_code=201, response_model=PairingCodeOut)
async def create_pairing_code(
    body: PairingCodeRequest, auth: ChildDep, session: SessionDep, container: ContainerDep
) -> PairingCodeOut:
    """Tạo mã 6 số để máy của một thành viên (thường là bố mẹ) vào gia đình."""
    member = await _member_in_family(session, auth, body.member_id)
    settings = container.settings
    code, pairing = await families.create_code(
        session, settings.secret_key, member, "device", settings.pairing_code_minutes
    )
    await session.commit()
    return PairingCodeOut(code=code, member_id=member.id, expires_at=pairing.expires_at)


@router.put("/devices/me/push-token", status_code=204)
async def set_push_token(body: PushTokenRequest, auth: AuthDep, session: SessionDep) -> Response:
    auth.device.push_token = body.push_token
    await session.commit()
    return Response(status_code=204)


@router.delete("/devices/me", status_code=204)
async def sign_out(auth: AuthDep, session: SessionDep) -> Response:
    """Đăng xuất máy này: mã đăng nhập hết hiệu lực ngay."""
    await families.revoke_device(session, auth.device.id)
    await session.commit()
    return Response(status_code=204)

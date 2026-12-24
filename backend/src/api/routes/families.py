"""Gia đình, thành viên, ghép máy. Người con quản lý; bố mẹ chỉ cần nhập mã 6 số một lần."""

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from pydantic import ValidationError

from src.api.deps import TOO_FAST, AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth, limit_ip
from src.core.clock import utcnow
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
from src.services import export, families, voice_proposals
from src.services.alerts import enqueue_device_joined
from src.services.families import Auth, family_members, members_with_devices, title_of, titles_for, voice_statuses
from src.services.settings import FamilySettings, FamilySettingsPatch, MemberSettings, MemberSettingsPatch
from src.services.titles import rename_bare, title_in_name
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
    session.add_all(enqueue_device_joined(member, members, titles_for(family, members, member.id)))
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
    await _check_voice(session, container, updated)
    members = await family_members(session, auth.family.id)
    ready = await voice_proposals.ready_voices(session, auth.family.id)
    titles = titles_for(auth.family, members)
    deliveries = voice_proposals.propose(auth.family, auth.member, members, ready, current, updated, titles, utcnow())
    if deliveries is not None:
        # Bố mẹ sẽ nghe một giọng khác: chờ bố mẹ đồng ý, các cài đặt khác áp dụng ngay.
        session.add_all(deliveries)
        updated = voice_proposals.keep_voice(current, updated)
    elif any(field in changes for field in voice_proposals.VOICE_FIELDS):
        auth.family.voice_proposal = None  # con đã chọn giọng khác, bỏ đề xuất đang chờ
    wake = bool(deliveries)
    auth.family.settings = updated.model_dump()
    await session.commit()
    if wake:
        container.dispatcher.wake()
    return FamilyOut.of(auth.family)


async def _check_voice(session, container, settings: FamilySettings) -> None:
    if settings.natural_voice and not await container.voice.is_natural_voice(settings.natural_voice):
        raise AppError(422, "Không có giọng này trong danh sách giọng của máy chủ.")
    if settings.voice == "child":
        member_id = settings.child_voice_member_id
        voices = await voice_statuses(session, [member_id] if member_id else [])
        if not member_id or voices.get(member_id) != "ready":
            raise AppError(422, "Người con này chưa có giọng sẵn sàng. Thu giọng trong Cài đặt trước nhé.")


@router.post("/family/voice-proposal/approve", response_model=FamilyOut)
async def approve_voice_proposal(auth: AuthDep, session: SessionDep, container: ContainerDep) -> FamilyOut:
    """Bố mẹ đồng ý giọng đọc mới. Người con đã đề xuất được báo lại."""
    return await _answer_voice_proposal(True, auth, session, container)


@router.post("/family/voice-proposal/decline", response_model=FamilyOut)
async def decline_voice_proposal(auth: AuthDep, session: SessionDep, container: ContainerDep) -> FamilyOut:
    """Bố mẹ giữ giọng đọc cũ. Người con đã đề xuất được báo lại."""
    return await _answer_voice_proposal(False, auth, session, container)


async def _answer_voice_proposal(approved: bool, auth: Auth, session, container) -> FamilyOut:
    if auth.member.role != "parent":
        raise AppError(403, "Chỉ bố mẹ mới đồng ý được giọng đọc mới.")
    family = auth.family
    proposed = voice_proposals.proposed_settings(family)
    if proposed is None:
        raise AppError(409, "Không có đề xuất nào đang chờ.")
    if approved:
        try:
            await _check_voice(session, container, proposed)
        except AppError:
            # Giọng đề xuất không còn (con đã xoá giọng, máy chủ bỏ giọng đó): bỏ đề xuất, giữ giọng cũ.
            family.voice_proposal = None
            await session.commit()
            raise AppError(409, "Giọng này không còn dùng được nữa. Con chọn lại sau nhé.") from None
        family.settings = proposed.model_dump()
        voice_proposals.approve_voices(family, await voice_proposals.ready_voices(session, family.id), utcnow())
    members = await family_members(session, family.id)
    delivery = voice_proposals.answer_delivery(family, approved, members, titles_for(family, members, auth.member.id))
    if delivery is not None:
        session.add(delivery)
    family.voice_proposal = None
    await session.commit()
    container.dispatcher.wake()
    return FamilyOut.of(family)


@router.delete("/family/voice-proposal", response_model=FamilyOut)
async def withdraw_voice_proposal(auth: ChildDep, session: SessionDep) -> FamilyOut:
    """Người con rút lại đề xuất đổi giọng."""
    auth.family.voice_proposal = None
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
        parents = [m for m in await family_members(session, family.id) if m.role == "parent"]
        for parent in parents:
            # Nhà một bố hoặc mẹ thì cách gọi chung cũng là của người đó; nhà hai người thì giữ cách gọi riêng.
            if len(parents) == 1:
                parent.title = None
            if parent.title is None:
                parent.display_name = rename_bare(parent.display_name, body.parent_title)
        family.parent_title = body.parent_title
    if body.child_title:
        family.child_title = body.child_title
    await session.commit()
    return FamilyOut.of(family)


@router.get("/family/export", response_class=HTMLResponse, dependencies=[limit_auth("export", 10, 3600)])
async def export_family(auth: ChildDep, session: SessionDep, container: ContainerDep) -> HTMLResponse:
    """Bản dữ liệu của gia đình để người con giữ: một trang HTML, không kèm ảnh và bản ghi âm."""
    page = await export.render(session, auth.family, container.cipher)
    return HTMLResponse(page, headers={"cache-control": "no-store"})


@router.delete("/family", status_code=204)
async def delete_family(auth: ChildDep, session: SessionDep, container: ContainerDep) -> Response:
    """Xoá hẳn gia đình và mọi dữ liệu (câu hỏi, ảnh, đơn thuốc, câu trả lời). Mọi máy bị đăng xuất."""
    await families.delete_family(session, container.storage, auth.family, container.voice.clone)
    await session.commit()
    return Response(status_code=204)


@router.post("/members", status_code=201, response_model=MemberOut)
async def add_member(body: CreateMemberRequest, auth: ChildDep, session: SessionDep) -> MemberOut:
    title = (body.title or title_in_name(body.display_name)) if body.role == "parent" else None
    member = Member(
        family_id=auth.family.id, role=body.role, display_name=body.display_name, title=title, phone=body.phone
    )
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
    if "title" in body.model_fields_set and member.role == "parent":
        member.title = body.title
        member.display_name = rename_bare(member.display_name, title_of(auth.family, member))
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

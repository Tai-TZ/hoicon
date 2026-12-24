"""Giọng đọc: giọng tự nhiên chung và giọng nhân bản của người con. Cả hai mặc định tắt.

Giọng của con chỉ đọc nội dung lấy từ cơ sở dữ liệu (câu con trả lời, lời con dặn, câu trả lời thường của trợ lý
nếu gia đình bật), không bao giờ đọc câu tuỳ ý client gửi lên, không đọc cảnh báo Đỏ, lừa đảo, cấp cứu, và không
đọc câu nào nói chuyện tiền, mã OTP, đường link, cài app.
"""

import logging
import re
from dataclasses import dataclass

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.core.errors import AppError, client_detail
from src.db.models import Event, Reply, VoiceProfile
from src.schemas.misc import (
    BuiltinVoiceOut,
    FamilyVoiceOut,
    TtsOut,
    TtsRequest,
    TtsSource,
    VoiceProfileOut,
    VoiceSampleIn,
    VoiceScriptOut,
    VoicesOut,
)
from src.services import events as event_queries
from src.services import notes as family_notes
from src.services import voice_proposals
from src.services.analysis.signals import detect
from src.services.families import Auth, family_members, titles_for, voice_statuses
from src.services.media import decode_base64_media
from src.services.settings import FamilySettings
from src.services.storage import detect_audio_type
from src.services.voice import profiles as voice_profiles
from src.services.voice.base import VoiceMissingError, VoiceProviderError
from src.services.voice.service import VoiceUnavailableError

logger = logging.getLogger(__name__)
router = APIRouter(tags=["giọng đọc"])

_AUDIO_ID = re.compile(r"[a-f0-9]{32}")
NOT_ENABLED = "Chưa bật giọng đọc tự nhiên."


def spoken_event(event: Event) -> str:
    """Cùng thứ tự app đọc: kết luận, việc cần làm, rồi lời giải thích."""
    return ". ".join(part for part in (event.title, ". ".join(event.actions), event.answer) if part)


@dataclass(frozen=True)
class Source:
    text: str
    # Lời của chính một người con (câu trả lời, lời dặn): đọc được bằng giọng con.
    child_words: bool
    # Người viết, để đọc bằng giọng của chính người đó.
    author_id: str | None
    # Câu trả lời thường của trợ lý (không phải cảnh báo): đọc bằng giọng con nếu gia đình bật.
    safe_answer: bool = False


async def _source(session, auth: Auth, source: TtsSource) -> Source:
    """Nội dung đã lưu cần đọc. Nguồn của nhà khác trả 404 như không tồn tại."""
    if source.kind == "reply":
        found = (
            await session.scalar(select(Reply).where(Reply.id == int(source.id), Reply.family_id == auth.family.id))
            if source.id.isdigit()
            else None
        )
        if found is None or not found.text:
            raise HTTPException(status_code=404, detail="Không có câu trả lời bằng chữ để đọc.")
        return Source(found.text, True, found.member_id)
    if source.kind == "note":
        note = await family_notes.get(session, auth.family.id, source.id)
        if note is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy lời dặn này.")
        return Source(note.answer, True, note.created_by)
    event = await event_queries.get(session, auth.family.id, source.id)
    if event is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi này.")
    safe = event.risk != "red" and event.kind not in ("scam", "emergency")
    note = await family_notes.get(session, auth.family.id, event.note_id) if event.note_id else None
    if note is not None and safe:
        # Câu trả lời lấy từ lời dặn là lời của người con đã viết lời dặn đó.
        return Source(spoken_event(event), True, note.created_by)
    return Source(spoken_event(event), False, None, safe_answer=safe)


async def _speak(
    container, session, text: str, profile: VoiceProfile | None, natural_voice: str | None
) -> tuple[str, bool]:
    """Đọc bằng giọng con nếu có; giọng con lỗi thì đọc bằng giọng chung để bố mẹ vẫn nghe được. Trả (mã, giọng con?)."""
    if profile is not None and profile.provider_voice_id:
        try:
            return await container.voice.speak(text, profile.provider_voice_id, cloned=True), True
        except VoiceMissingError:
            # Máy chủ giọng tự host vừa khởi động lại và quên giọng con: đăng ký lại từ bản thu rồi thử lần nữa.
            try:
                voice_id = await voice_profiles.reregister(container.storage, container.voice.clone, profile)
                await session.commit()
                return await container.voice.speak(text, voice_id, cloned=True), True
            except VoiceProviderError:
                logger.exception("Đăng ký lại giọng con lỗi, đọc bằng giọng chung")
        except VoiceProviderError:
            logger.exception("Giọng con lỗi, đọc bằng giọng chung")
    return await container.voice.speak(text, natural_voice), False


def _speak_errors(container, error: Exception) -> HTTPException:
    if isinstance(error, VoiceUnavailableError):
        return HTTPException(status_code=503, detail=NOT_ENABLED)
    logger.exception("Tạo giọng đọc lỗi")
    return HTTPException(
        status_code=502, detail=client_detail("Chưa tạo được giọng đọc.", error, container.settings.is_dev)
    )


@router.post("/tts", response_model=TtsOut, dependencies=[limit_auth("tts", 60, 60)])
async def tts(body: TtsRequest, auth: AuthDep, session: SessionDep, container: ContainerDep) -> TtsOut:
    """Tạo giọng đọc. Câu tuỳ ý luôn đọc bằng giọng chung; giọng con cần `source` và chỉ dùng khi đủ điều kiện."""
    settings = FamilySettings.load(auth.family.settings)
    natural_voice = settings.natural_voice
    if body.natural_voice:
        # Nghe thử một giọng có sẵn trước khi chọn. Không bao giờ nhận tên giọng nhân bản (giọng con nhà khác).
        if not await container.voice.is_natural_voice(body.natural_voice):
            raise HTTPException(status_code=422, detail="Không có giọng này.")
        natural_voice = body.natural_voice
    choice = None
    if body.source:
        source = await _source(session, auth, body.source)
        text = source.text
        allowed = source.child_words or (source.safe_answer and settings.child_voice_for_answers)
        # Giọng con không bao giờ nói chuyện tiền, mã OTP, đường link, cài app, kể cả lời chính con viết:
        # tài khoản của con có bị chiếm thì kẻ gian cũng không mượn được "giọng con" để xin tiền bố mẹ.
        if body.voice == "child" and allowed and not detect(text).risky_request:
            author = source.author_id if source.child_words else None
            choice = await voice_profiles.choose_voice(session, settings, container.voice.clone, author)
    else:
        text = body.text or ""
    profile, speaker = choice or (None, None)
    try:
        audio_id, child = await _speak(container, session, text[:1500], profile, natural_voice)
    except (VoiceUnavailableError, VoiceProviderError) as e:
        raise _speak_errors(container, e) from e
    return TtsOut(
        id=audio_id,
        url=f"/api/v1/tts/{audio_id}",
        voice="child" if child else "default",
        speaker=speaker if child else None,
    )


@router.get("/tts/{audio_id}")
async def tts_audio(audio_id: str, container: ContainerDep) -> Response:
    # Không cần đăng nhập để trình phát âm thanh tải được; mã là băm của câu nên không đoán ra được.
    found = container.voice.get(audio_id) if _AUDIO_ID.fullmatch(audio_id) else None
    if found is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy giọng đọc.")
    audio, media_type = found
    return Response(content=audio, media_type=media_type, headers={"cache-control": "private, max-age=86400"})


@router.get("/voices", response_model=VoicesOut)
async def voices(auth: AuthDep, session: SessionDep, container: ContainerDep) -> VoicesOut:
    """Các giọng gia đình chọn được: giọng có sẵn của máy chủ giọng, và giọng nhân bản của từng người con."""
    try:
        natural = await container.voice.natural_voices()
    except VoiceProviderError:
        logger.exception("Không lấy được danh sách giọng")
        natural = []
    members = [m for m in await family_members(session, auth.family.id) if m.role == "child"]
    statuses = await voice_statuses(session, [m.id for m in members])
    return VoicesOut(
        natural_enabled=container.voice.natural is not None,
        natural=[BuiltinVoiceOut(id=v.id, name=v.name, description=v.description, gender=v.gender) for v in natural],
        clone_enabled=container.voice.clone is not None,
        family=[
            FamilyVoiceOut(member_id=m.id, name=m.display_name, status=statuses.get(m.id, "none")) for m in members
        ],
    )


@router.post("/voice/preview", response_model=TtsOut, dependencies=[limit_auth("voice-preview", 20, 3600)])
async def voice_preview(auth: ChildDep, session: SessionDep, container: ContainerDep) -> TtsOut:
    """Người con nghe thử giọng nhân bản của chính mình (một câu cố định) trước khi bật cho máy bố mẹ."""
    if container.voice.clone is None:
        raise HTTPException(status_code=503, detail="Máy chủ chưa bật nhân bản giọng.")
    profile = await voice_profiles.voice_of(session, auth.member.id, container.voice.clone)
    if profile is None:
        raise HTTPException(status_code=409, detail="Giọng của bạn chưa sẵn sàng.")
    titles = titles_for(auth.family, await family_members(session, auth.family.id))
    sentence = voice_profiles.preview_sentence(titles, auth.member.display_name)
    try:
        audio_id, child = await _speak(container, session, sentence, profile, None)
    except (VoiceUnavailableError, VoiceProviderError) as e:
        raise _speak_errors(container, e) from e
    if not child:
        raise HTTPException(status_code=502, detail="Chưa tạo được giọng của bạn, thử lại sau nhé.")
    return TtsOut(id=audio_id, url=f"/api/v1/tts/{audio_id}", voice="child", speaker=auth.member.display_name)


@router.post(
    "/family/voice-proposal/preview", response_model=TtsOut, dependencies=[limit_auth("voice-preview", 20, 3600)]
)
async def voice_proposal_preview(auth: AuthDep, session: SessionDep, container: ContainerDep) -> TtsOut:
    """Bố mẹ nghe thử giọng con đề xuất (một câu cố định) trước khi đồng ý."""
    proposed = voice_proposals.proposed_settings(auth.family)
    if proposed is None:
        raise HTTPException(status_code=409, detail="Không có đề xuất nào đang chờ.")
    members = await family_members(session, auth.family.id)
    titles = titles_for(auth.family, members, auth.member.id)
    profile, name = None, ""
    if proposed.voice == "child":
        # Giọng mới cần đồng ý trước, rồi tới giọng chính gia đình chọn. Chưa đồng ý nên không lọc approved_at.
        waiting = (auth.family.voice_proposal or {}).get("voices") or [proposed.child_voice_member_id]
        profile = await voice_profiles.voice_of(session, waiting[0], container.voice.clone)
        if profile is None:
            raise HTTPException(status_code=409, detail="Giọng này chưa sẵn sàng.")
        name = next((m.display_name for m in members if m.id == profile.member_id), "")
        sentence = voice_profiles.preview_sentence(titles, name)
    else:
        sentence = f"{titles.Parent} ơi, đây là giọng đọc mới {titles.child} chọn cho {titles.parent}."
    try:
        audio_id, child = await _speak(container, session, sentence, profile, proposed.natural_voice)
    except (VoiceUnavailableError, VoiceProviderError) as e:
        raise _speak_errors(container, e) from e
    if profile is not None and not child:
        raise HTTPException(status_code=502, detail="Chưa tạo được giọng này, thử lại sau nhé.")
    return TtsOut(
        id=audio_id, url=f"/api/v1/tts/{audio_id}", voice="child" if child else "default", speaker=name or None
    )


def _profile_out(container, profile) -> VoiceProfileOut:
    enabled = container.voice.clone is not None
    if profile is None:
        return VoiceProfileOut(
            enabled=enabled, status="none", provider=None, consented_at=None, error=None, updated_at=None
        )
    return VoiceProfileOut(
        enabled=enabled,
        status=profile.status,
        provider=profile.provider,
        consented_at=profile.consented_at,
        error=profile.error,
        updated_at=profile.updated_at,
    )


@router.get("/voice/profile", response_model=VoiceProfileOut)
async def voice_profile(auth: ChildDep, session: SessionDep, container: ContainerDep) -> VoiceProfileOut:
    return _profile_out(container, await voice_profiles.get_profile(session, auth.member.id))


@router.get("/voice/script", response_model=VoiceScriptOut)
async def voice_script(auth: ChildDep, session: SessionDep) -> VoiceScriptOut:
    """Câu đồng ý và đoạn văn người con đọc trong MỘT lần thu."""
    titles = titles_for(auth.family, await family_members(session, auth.family.id))
    return VoiceScriptOut(
        consent=voice_profiles.consent_sentence(auth.member.display_name, titles),
        passage=voice_profiles.passage(titles),
        min_seconds=voice_profiles.MIN_SECONDS,
        max_seconds=voice_profiles.MAX_SECONDS,
    )


@router.post(
    "/voice/profile", status_code=202, response_model=VoiceProfileOut, dependencies=[limit_auth("voice", 5, 3600)]
)
async def upload_voice(
    body: VoiceSampleIn, auth: ChildDep, session: SessionDep, container: ContainerDep
) -> VoiceProfileOut:
    """Người con tự thu giọng mình (kèm câu đồng ý). Nhân bản chạy nền; hỏi lại GET tới khi `ready`."""
    clone = container.voice.clone
    if clone is None:
        raise HTTPException(status_code=503, detail="Máy chủ chưa bật nhân bản giọng.")
    sample = decode_base64_media(
        body.sample_base64, container.settings.max_voice_sample_bytes, detect_audio_type, "Bản thu giọng"
    )
    if sample is None:
        raise AppError(422, "Cần bản thu giọng.")
    titles = titles_for(auth.family, await family_members(session, auth.family.id))
    consent = voice_profiles.consent_sentence(auth.member.display_name, titles)
    profile = await voice_profiles.save_sample(session, container.storage, clone, auth.member, consent, *sample)
    await session.commit()
    container.dispatcher.wake()
    return _profile_out(container, profile)


@router.delete("/voice/profile", status_code=204)
async def delete_voice(auth: ChildDep, session: SessionDep, container: ContainerDep) -> Response:
    """Xoá giọng nhân bản ở nhà cung cấp, bản thu, và tắt giọng con trên máy bố mẹ nếu đang dùng."""
    profile = await voice_profiles.get_profile(session, auth.member.id)
    if profile is not None:
        await voice_profiles.delete_profile(session, container.storage, container.voice.clone, profile)
        await session.commit()
    return Response(status_code=204)

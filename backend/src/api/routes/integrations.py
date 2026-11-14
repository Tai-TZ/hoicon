"""Dịch vụ bên ngoài, đều tuỳ chọn: giọng đọc tự nhiên (mặc định tắt) và Telegram."""

import logging
import re

from fastapi import APIRouter, HTTPException, Response

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.core.errors import client_detail
from src.schemas.family import TelegramLinkOut
from src.schemas.misc import TtsOut, TtsRequest
from src.services import families

logger = logging.getLogger(__name__)
router = APIRouter()

_AUDIO_ID = re.compile(r"[a-f0-9]{32}")


@router.post("/tts", response_model=TtsOut, tags=["giọng đọc"], dependencies=[limit_auth("tts", 60, 60)])
async def tts(body: TtsRequest, _: AuthDep, container: ContainerDep) -> TtsOut:
    """Tạo giọng đọc cho một câu; tải file WAV ở GET /tts/{id}.wav. Tắt thì app dùng giọng có sẵn của máy."""
    service = container.tts
    if not service.enabled:
        raise HTTPException(status_code=503, detail="Chưa bật giọng đọc tự nhiên.")
    try:
        return TtsOut(id=await service.synthesize(body.text))
    except Exception as e:
        logger.exception("Tạo giọng đọc lỗi")
        detail = client_detail("Chưa tạo được giọng đọc.", e, container.settings.is_dev)
        raise HTTPException(status_code=502, detail=detail) from e


@router.get("/tts/{audio_id}.wav", tags=["giọng đọc"])
async def tts_audio(audio_id: str, container: ContainerDep) -> Response:
    # Không cần đăng nhập để trình phát âm thanh tải được; mã là băm của câu nên không đoán ra được.
    audio = container.tts.get(audio_id) if _AUDIO_ID.fullmatch(audio_id) else None
    if audio is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy giọng đọc.")
    return Response(content=audio, media_type="audio/wav", headers={"cache-control": "private, max-age=86400"})


@router.post("/telegram/link", response_model=TelegramLinkOut, tags=["gia đình"])
async def telegram_link(auth: ChildDep, session: SessionDep, container: ContainerDep) -> TelegramLinkOut:
    """Người con mở đường link này để nối Telegram của mình: cảnh báo sẽ tới Telegram kèm nút trả lời."""
    if container.telegram is None:
        raise HTTPException(status_code=503, detail="Máy chủ chưa bật Telegram.")
    settings = container.settings
    code, pairing = await families.create_code(
        session, settings.secret_key, auth.member, "telegram", settings.pairing_code_minutes
    )
    await session.commit()
    return TelegramLinkOut(url=container.telegram.link_url(code), expires_at=pairing.expires_at)

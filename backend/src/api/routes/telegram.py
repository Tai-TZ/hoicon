"""Nối Telegram (tuỳ chọn) cho từng người con."""

from fastapi import APIRouter, HTTPException

from src.api.deps import ChildDep, ContainerDep, SessionDep
from src.schemas.family import TelegramLinkOut
from src.services import families

router = APIRouter(tags=["gia đình"])


@router.post("/telegram/link", response_model=TelegramLinkOut)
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

"""Luồng chính: bố mẹ gửi ảnh hoặc câu hỏi -> phân tích -> lưu -> báo người nhà khi cần.

Luật cứng bằng code, không tuỳ model: cấp cứu luôn là Đỏ; Đỏ luôn báo người con; cần người xem lại cũng báo.
"""

import base64
import binascii
import logging
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.errors import AppError
from src.core.security import new_id
from src.db.models import Event
from src.services import events as event_queries
from src.services import prescriptions
from src.services.alerts import enqueue_event_alert
from src.services.analysis.rules import AnalysisInput
from src.services.analysis.service import AnalysisService
from src.services.families import Auth, family_members, titles_for
from src.services.storage import FileStorage, detect_image_type

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AskRequest:
    text: str | None
    image_base64: str | None
    thread_id: str | None
    client_request_id: str | None


def decode_image(image_base64: str | None, max_bytes: int) -> tuple[bytes, str] | None:
    if not image_base64:
        return None
    try:
        image = base64.b64decode(image_base64.split(",")[-1], validate=True)
    except (ValueError, binascii.Error):
        raise AppError(422, "Ảnh gửi lên bị lỗi, chụp lại giúp con nhé.") from None
    if len(image) > max_bytes:
        raise AppError(413, "Ảnh quá lớn, chụp lại giúp con nhé.")
    image_type = detect_image_type(image)
    if image_type is None:
        raise AppError(422, "Ảnh gửi lên không đọc được, chụp lại giúp con nhé.")
    return image, image_type


async def _existing(session: AsyncSession, family_id: str, client_request_id: str | None) -> Event | None:
    if not client_request_id:
        return None
    return await session.scalar(
        select(Event).where(Event.family_id == family_id, Event.client_request_id == client_request_id)
    )


async def ask(
    session: AsyncSession,
    auth: Auth,
    request: AskRequest,
    analysis: AnalysisService,
    storage: FileStorage,
    max_image_bytes: int,
) -> tuple[Event, bool]:
    """Trả (sự kiện, có cảnh báo mới cần gửi không)."""
    family, member = auth.family, auth.member
    # Bấm "Thử lại" sau khi mạng chập chờn: trả lại đúng kết quả cũ, không tạo cảnh báo thứ hai.
    if existing := await _existing(session, family.id, request.client_request_id):
        return existing, False

    text = (request.text or "").strip() or None
    decoded = decode_image(request.image_base64, max_image_bytes)
    if not text and not decoded:
        raise AppError(422, "Cần gửi ảnh hoặc câu hỏi.")
    image, image_type = decoded or (None, None)

    thread_id = request.thread_id or new_id()
    members = await family_members(session, family.id)
    titles = titles_for(family, members)
    outcome = await analysis.analyze(
        session,
        AnalysisInput(
            text=text,
            image=image,
            titles=titles,
            history=await event_queries.thread_history(session, family.id, thread_id),
            family_phones=frozenset(m.phone for m in members if m.phone),
        ),
    )
    result = outcome.analysis
    risk = "red" if result.kind == "emergency" else result.risk
    event = Event(
        id=new_id(),
        family_id=family.id,
        asked_by=member.id,
        thread_id=thread_id,
        client_request_id=request.client_request_id,
        kind=result.kind,
        risk=risk,
        confidence=result.confidence,
        title=result.title,
        answer=result.answer,
        actions=result.actions,
        signals=outcome.signals,
        alert_summary=result.alert_summary,
        needs_review=result.needs_review,
        analyzer=outcome.analyzer,
        question_text=text,
    )
    if image:
        event.image_key = f"events/{family.id}/{event.id}"
        event.image_type = image_type
        await storage.put(event.image_key, image)
    # Gán cả khi là None: đánh dấu quan hệ đã nạp, đọc lại sau commit không phải truy vấn thêm.
    event.prescription = prescriptions.from_analysis(event, result, member.id)
    session.add(event)
    alerting = risk == "red" or result.needs_review
    if alerting:
        session.add_all(enqueue_event_alert(event, members, titles))

    family_id, image_key = family.id, event.image_key
    try:
        await session.commit()
    except IntegrityError:
        # Hai lần gửi cùng client_request_id chạy song song: lần sau thua, trả kết quả của lần trước.
        await session.rollback()
        if image_key:
            await storage.delete(image_key)
        if existing := await _existing(session, family_id, request.client_request_id):
            return existing, False
        raise
    logger.info(
        "Đã trả lời câu hỏi",
        extra={"event_id": event.id, "kind": event.kind, "risk": event.risk, "analyzer": event.analyzer},
    )
    return event, alerting

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import select

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.core.errors import AppError
from src.db.models import Reply
from src.schemas.misc import RepliesOut, ReplyOut, ReplyRequest
from src.services import events as event_queries
from src.services.media import decode_base64_media
from src.services.replies import create_reply, save_as_note
from src.services.storage import detect_audio_type

router = APIRouter(tags=["con trả lời"])


@router.post("/replies", status_code=201, response_model=ReplyOut, dependencies=[limit_auth("reply", 30, 60)])
async def reply(body: ReplyRequest, auth: ChildDep, session: SessionDep, container: ContainerDep) -> ReplyOut:
    """Người con trả lời bằng chữ hoặc bằng giọng thật; máy bố mẹ nhận thông báo, hiện và đọc hoặc phát."""
    event = await event_queries.get(session, auth.family.id, body.event_id) if body.event_id else None
    if body.event_id and event is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi này.")
    if body.save_as_note and (event is None or not event.question_text or not body.text):
        raise AppError(422, "Chỉ lưu thành lời dặn được khi trả lời bằng chữ cho một câu hỏi bằng lời.")
    audio = decode_base64_media(body.audio_base64, container.settings.max_audio_bytes, detect_audio_type, "Lời nhắn")
    created = await create_reply(session, auth.family, auth.member, body.event_id, body.text, audio, container.storage)
    if body.save_as_note and event is not None:
        await save_as_note(session, container.storage, created, auth.member, event, audio)
    await session.commit()
    container.dispatcher.wake()
    return ReplyOut.of(created)


@router.get("/replies", response_model=RepliesOut)
async def replies(
    auth: AuthDep,
    session: SessionDep,
    after: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> RepliesOut:
    """Các câu người con trả lời có id lớn hơn `after`, cũ trước."""
    rows = await session.scalars(
        select(Reply).where(Reply.family_id == auth.family.id, Reply.id > after).order_by(Reply.id).limit(limit)
    )
    return RepliesOut(replies=[ReplyOut.of(r) for r in rows])


@router.get("/replies/{reply_id}/audio")
async def reply_audio(reply_id: int, auth: AuthDep, session: SessionDep, container: ContainerDep) -> Response:
    found = await session.scalar(select(Reply).where(Reply.id == reply_id, Reply.family_id == auth.family.id))
    audio = await container.storage.get(found.audio_key) if found and found.audio_key else None
    if audio is None:
        raise HTTPException(status_code=404, detail="Không còn lời nhắn thoại này.")
    return Response(
        audio, media_type=found.audio_type or "audio/mp4", headers={"cache-control": "private, max-age=3600"}
    )

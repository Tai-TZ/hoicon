from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.db.models import Reply
from src.schemas.misc import RepliesOut, ReplyOut, ReplyRequest
from src.services import events as event_queries
from src.services.replies import create_reply

router = APIRouter(tags=["con trả lời"])


@router.post("/replies", status_code=201, response_model=ReplyOut, dependencies=[limit_auth("reply", 30, 60)])
async def reply(body: ReplyRequest, auth: ChildDep, session: SessionDep, container: ContainerDep) -> ReplyOut:
    """Người con trả lời; máy bố mẹ nhận thông báo, hiện và đọc to câu này."""
    if body.event_id and await event_queries.get(session, auth.family.id, body.event_id) is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi này.")
    created = await create_reply(session, auth.family, auth.member, body.event_id, body.text)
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

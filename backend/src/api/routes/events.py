"""Hỏi và xem lại các câu đã hỏi. Mọi truy vấn lọc theo gia đình của token; sự kiện nhà khác trả 404."""

from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import select

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.core.clock import utcnow
from src.core.errors import AppError
from src.db.models import AlertDelivery, Event
from src.schemas.event import (
    AskRequest,
    ContentReportRequest,
    EventOut,
    EventsPage,
    FeedbackRequest,
    HelpfulRequest,
    IndicatorOut,
    ReportOut,
    ReportRequest,
)
from src.services import asking, content_reports, duty, progress, scams
from src.services import events as event_queries
from src.services.families import Auth, family_members, titles_for

router = APIRouter(tags=["câu hỏi"])

NOT_FOUND = "Không tìm thấy câu hỏi này."


async def _names(session, family_id: str) -> dict[str, str]:
    return {m.id: m.display_name for m in await family_members(session, family_id)}


async def _one(session, auth: Auth, event: Event, container) -> EventOut:
    """Một câu, kèm thang chuyển tiếp (đang chờ ai) cho màn hình kết quả."""
    found = await progress.for_event(session, event, utcnow(), container.settings.escalate_after_minutes)
    return EventOut.of(event, await _names(session, auth.family.id), found)


async def _event(session, auth: Auth, event_id: str) -> Event:
    event = await event_queries.get(session, auth.family.id, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return event


@router.post(
    "/ask",
    response_model=EventOut,
    dependencies=[limit_auth("ask", 15, 60), limit_auth("ask-day", 300, 86400, per="family")],
)
async def ask(body: AskRequest, auth: AuthDep, session: SessionDep, container: ContainerDep) -> EventOut:
    """Bố mẹ gửi ảnh hoặc câu hỏi. Trả nhận định Đỏ/Vàng/Xanh; Đỏ hoặc cần người xem thì báo người con."""
    event, alerting = await asking.ask(
        session,
        auth,
        asking.AskRequest(body.text, body.image_base64, body.thread_id, body.client_request_id, body.image_text),
        container.analysis,
        container.storage,
        container.settings.max_image_bytes,
        container.cipher,
    )
    if alerting:
        container.dispatcher.wake()
    return await _one(session, auth, event, container)


@router.get("/events", response_model=EventsPage)
async def list_events(
    auth: AuthDep,
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
    kind: Literal["scam", "prescription", "document", "other", "emergency"] | None = None,
    risk: Literal["red", "yellow", "green"] | None = None,
) -> EventsPage:
    """Các câu gia đình đã hỏi, mới nhất trước. Gửi `next_cursor` để lấy trang sau."""
    page, next_cursor = await event_queries.list_page(session, auth.family.id, limit, cursor, kind, risk)
    names = await _names(session, auth.family.id)
    return EventsPage(events=[EventOut.of(e, names) for e in page], next_cursor=next_cursor)


@router.get("/events/{event_id}", response_model=EventOut)
async def get_event(event_id: str, auth: AuthDep, session: SessionDep, container: ContainerDep) -> EventOut:
    return await _one(session, auth, await _event(session, auth, event_id), container)


@router.get("/events/{event_id}/image")
async def event_image(event_id: str, auth: AuthDep, session: SessionDep, container: ContainerDep) -> Response:
    event = await _event(session, auth, event_id)
    image = await container.storage.get(event.image_key) if event.image_key else None
    if image is None:
        raise HTTPException(status_code=404, detail="Ảnh không còn (ảnh chỉ được giữ một thời gian).")
    return Response(
        content=image, media_type=event.image_type or "image/jpeg", headers={"cache-control": "private, max-age=3600"}
    )


@router.post("/events/{event_id}/seen", response_model=EventOut)
async def mark_seen(event_id: str, auth: ChildDep, session: SessionDep, container: ContainerDep) -> EventOut:
    """Người con đã mở cảnh báo: máy bố mẹ hiện "Con đã xem"."""
    event = await _event(session, auth, event_id)
    if event.seen_at is None:
        event.seen_at = utcnow()
        event.seen_by = auth.member.id
        await session.commit()
    return await _one(session, auth, event, container)


@router.post("/events/{event_id}/claim", response_model=EventOut)
async def claim(event_id: str, auth: ChildDep, session: SessionDep, container: ContainerDep) -> EventOut:
    """ "Tôi nhận việc này": các con khác đã được báo thì biết đã có người lo; thôi chuyển cho người tiếp theo."""
    event = await _event(session, auth, event_id)
    if event.claimed_by == auth.member.id:
        return await _one(session, auth, event, container)
    if event.claimed_by is not None:
        names = await _names(session, auth.family.id)
        raise HTTPException(
            status_code=409, detail=f"{names.get(event.claimed_by, 'Người khác')} đã nhận việc này rồi."
        )
    now = utcnow()
    event.claimed_by, event.claimed_at = auth.member.id, now
    if event.seen_at is None:
        event.seen_at, event.seen_by = now, auth.member.id
    notified = set(
        await session.scalars(
            select(AlertDelivery.member_id).where(
                AlertDelivery.event_id == event.id,
                AlertDelivery.kind.in_(("alert", "escalation")),
                AlertDelivery.status == "sent",
            )
        )
    )
    members = await family_members(session, auth.family.id)
    session.add_all(
        duty.claim_deliveries(event, auth.member, notified, titles_for(auth.family, members, event.asked_by))
    )
    await session.commit()
    container.dispatcher.wake()
    return await _one(session, auth, event, container)


@router.delete("/events/{event_id}/claim", response_model=EventOut)
async def release(event_id: str, auth: ChildDep, session: SessionDep, container: ContainerDep) -> EventOut:
    """Trả lại việc đã nhận (chỉ người đã nhận)."""
    event = await _event(session, auth, event_id)
    if event.claimed_by == auth.member.id:
        event.claimed_by, event.claimed_at = None, None
        await session.commit()
    return await _one(session, auth, event, container)


@router.post("/events/{event_id}/helpful", response_model=EventOut)
async def helpful(
    event_id: str, body: HelpfulRequest, auth: AuthDep, session: SessionDep, container: ContainerDep
) -> EventOut:
    """Bố mẹ bấm "Câu trả lời có giúp không?". Số liệu dùng để đo giá trị khi dùng thử."""
    event = await _event(session, auth, event_id)
    event.helpful = body.helpful
    event.helpful_at = utcnow()
    await session.commit()
    return await _one(session, auth, event, container)


@router.post("/events/{event_id}/feedback", response_model=EventOut)
async def feedback(event_id: str, body: FeedbackRequest, auth: ChildDep, session: SessionDep) -> EventOut:
    """Người con đánh dấu nhận định đúng hay sai, để cải thiện bộ phân tích."""
    event = await _event(session, auth, event_id)
    event.feedback = body.verdict
    event.feedback_note = body.note.strip() or None
    await session.commit()
    return EventOut.of(event, await _names(session, auth.family.id))


@router.post(
    "/events/{event_id}/content-report",
    response_model=EventOut,
    dependencies=[limit_auth("content-report", 30, 3600)],
)
async def content_report(
    event_id: str, body: ContentReportRequest, auth: AuthDep, session: SessionDep, container: ContainerDep
) -> EventOut:
    """Báo câu trả lời sai, nguy hiểm hay khó chịu. Bố mẹ báo thì người con được báo để xem lại."""
    event = await _event(session, auth, event_id)
    await content_reports.report(session, auth.family, auth.member, event, body.reason, body.note, utcnow())
    await session.commit()
    container.dispatcher.wake()
    return await _one(session, auth, event, container)


@router.post(
    "/events/{event_id}/report", response_model=ReportOut, dependencies=[limit_auth("report", 20, 3600, per="family")]
)
async def report(
    event_id: str, body: ReportRequest, auth: ChildDep, session: SessionDep, container: ContainerDep
) -> ReportOut:
    """Gửi tin lừa đảo lên kho cộng đồng: chỉ chữ và các số, đường link, tài khoản trong tin; không gửi ảnh."""
    event = await _event(session, auth, event_id)
    content = (body.text or event.question_text or event.image_text or "").strip()
    if not content:
        raise AppError(422, "Gõ lại nội dung tin lừa đảo trong ảnh để gửi lên kho chung nhé.")
    created, indicators = await scams.report_event(session, event, content, body.note, container.settings.secret_key)
    await session.commit()
    return ReportOut(
        report_id=created.id,
        indicators=[IndicatorOut(kind=i.kind, value=i.value, reports=i.report_count) for i in indicators],
    )

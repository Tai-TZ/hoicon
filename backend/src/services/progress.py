"""Thang chuyển tiếp cho máy bố mẹ: câu hỏi đang ở bước nào, đang chờ ai.

Hỏi Con không trả lời chắc được thì chuyển cho các con. Máy bố mẹ cần biết thật cụ thể để không hoang mang:
đã báo được tới máy con nào, con nào đang trong giờ yên tĩnh (và mấy giờ mới báo), bao giờ Hỏi Con nhắc lại,
con nào đã xem, con nào đã trả lời. Chỉ nói "đã báo" khi máy chủ gửi được thật.
"""

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import AlertDelivery, Event, Reply
from src.services.families import family_members
from src.services.settings import MemberSettings

ChildStatus = Literal["sending", "quiet", "sent", "failed"]


@dataclass(frozen=True)
class ChildStep:
    member_id: str
    name: str
    # sending: đang gửi; quiet: con đang trong giờ yên tĩnh, `at` là lúc sẽ báo; sent: đã tới máy, `at` là lúc gửi;
    # failed: không gửi được tới máy nào của con này.
    status: ChildStatus
    at: datetime | None = None


@dataclass
class Progress:
    children: list[ChildStep] = field(default_factory=list)
    # Đỏ đã tới máy con mà chưa ai xem: lúc Hỏi Con sẽ nhắc lại các con.
    remind_at: datetime | None = None
    reminded_at: datetime | None = None
    replied_by: str | None = None
    replied_at: datetime | None = None


def _child_step(member, deliveries: list[AlertDelivery], now: datetime) -> ChildStep:
    sent = [d.sent_at for d in deliveries if d.status == "sent" and d.sent_at]
    if sent:
        return ChildStep(member.id, member.display_name, "sent", min(sent))
    pending = [d for d in deliveries if d.status == "pending"]
    if not pending:
        return ChildStep(member.id, member.display_name, "failed")
    if not any(d.urgent for d in pending):
        until = MemberSettings.load(member.settings).quiet_until(now)
        if until:
            return ChildStep(member.id, member.display_name, "quiet", until)
    return ChildStep(member.id, member.display_name, "sending")


async def for_event(session: AsyncSession, event: Event, now: datetime, escalate_after_minutes: int) -> Progress | None:
    """None khi câu này không chuyển cho con (Hỏi Con đã tự trả lời)."""
    if event.alert_state is None:
        return None
    deliveries = list(
        await session.scalars(
            select(AlertDelivery).where(AlertDelivery.event_id == event.id, AlertDelivery.kind == "alert")
        )
    )
    progress = Progress(reminded_at=event.escalated_at)
    for member in await family_members(session, event.family_id):
        mine = [d for d in deliveries if d.member_id == member.id]
        # Con ghép máy sau khi câu này được gửi thì không có trong thang.
        if member.role == "child" and mine:
            progress.children.append(_child_step(member, mine, now))
    if event.risk == "red" and event.alert_state == "delivered" and not event.seen_at and not event.escalated_at:
        progress.remind_at = max(event.created_at + timedelta(minutes=escalate_after_minutes), now)
    first_reply = await session.scalar(
        select(Reply).where(Reply.event_id == event.id).order_by(Reply.created_at, Reply.id).limit(1)
    )
    if first_reply is not None:
        progress.replied_by, progress.replied_at = first_reply.from_name, first_reply.created_at
    return progress

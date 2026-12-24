"""Phân công giữa các con (B5): ai trực tuần này, ai nhận việc, chuyển người tiếp theo khi chưa ai xem.

Nhà nhiều con hay đùn đẩy, hoặc cả ba cùng gọi mẹ một lúc. Khi gia đình bật phân công:
- Việc không khẩn (Vàng, câu Hỏi Con chưa trả lời chắc) báo người trực trước. Người trực đang trong giờ yên tĩnh
  thì báo người tiếp theo đang thức.
- Quá `handoff_minutes` mà chưa ai mở xem, chưa ai nhận, chưa ai trả lời thì chuyển người tiếp theo, tới hết lượt.
- Đỏ luôn báo mọi người cùng lúc như trước: không bao giờ để cảnh báo khẩn chờ tới lượt.
- "Tôi nhận việc này": các con khác đã được báo thì biết đã có người lo, không gọi trùng.
"""

from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import VIETNAM
from src.db.models import AlertDelivery, Event, Family, Member, Reply
from src.services.families import family_members, titles_for
from src.services.settings import FamilySettings, MemberSettings
from src.services.titles import Titles

# Quá một ngày thì thôi chuyển: chuyện đã cũ, bản tin buổi tối đã nhắc.
HANDOFF_WINDOW = timedelta(days=1)


def ordered_children(settings: FamilySettings, members: list[Member], now: datetime) -> list[Member]:
    """Các con theo thứ tự trực, người trực tuần này đứng đầu."""
    children = [m for m in members if m.role == "child"]
    rank = {member_id: i for i, member_id in enumerate(settings.duty_order)}
    children.sort(key=lambda m: (rank.get(m.id, len(rank)), m.created_at))
    if settings.duty_rotate_weekly and children:
        local = now.astimezone(VIETNAM).date()
        week = (local - timedelta(days=local.weekday())).toordinal() // 7
        shift = week % len(children)
        children = children[shift:] + children[:shift]
    return children


def routes_in_turn(event: Event, settings: FamilySettings, members: list[Member]) -> bool:
    """Câu này báo lần lượt từng người (thay vì mọi người cùng lúc)?"""
    return settings.duty_enabled and event.risk != "red" and sum(m.role == "child" for m in members) > 1


def next_child(candidates: list[Member], now: datetime) -> Member | None:
    """Người đầu tiên đang không trong giờ yên tĩnh; ai cũng đang ngủ thì người đầu (thông báo chờ tới sáng)."""
    awake = [m for m in candidates if not MemberSettings.load(m.settings).quiet_until(now)]
    return (awake or candidates or [None])[0]


def handoff_delivery(event: Event, child: Member, before: Member | None, titles: Titles) -> list[AlertDelivery]:
    summary = event.alert_summary or event.title
    body = f"{summary} Chuyển tới bạn vì {before.display_name} chưa xem." if before else summary
    channels = ["push", "telegram"] if child.telegram_chat_id else ["push"]
    return [
        AlertDelivery(
            family_id=event.family_id,
            member_id=child.id,
            event_id=event.id,
            channel=channel,
            kind="alert",
            title=f"{titles.Parent} nhờ {titles.child} xem giúp",
            body=body,
            data={"type": "alert", "event_id": event.id},
            urgent=False,
        )
        for channel in channels
    ]


async def hand_off(session: AsyncSession, now: datetime) -> int:
    """Chuyển các việc chưa ai xem sang người tiếp theo. Trả số việc đã chuyển."""
    # Vòng này chạy vài giây một lần: lấy luôn gia đình cùng việc, bỏ sớm nhà không bật phân công.
    rows = await session.execute(
        select(Event, Family)
        .join(Family, Family.id == Event.family_id)
        .where(
            Event.alert_state.is_not(None),
            Event.risk != "red",
            Event.seen_at.is_(None),
            Event.claimed_at.is_(None),
            Event.created_at >= now - HANDOFF_WINDOW,
        )
    )
    moved = 0
    members_of: dict[str, list[Member]] = {}
    for event, family in rows.all():
        settings = FamilySettings.load(family.settings)
        if not settings.duty_enabled:
            continue
        if family.id not in members_of:
            members_of[family.id] = await family_members(session, family.id)
        members = members_of[family.id]
        if not routes_in_turn(event, settings, members):
            continue
        if await session.scalar(select(Reply.id).where(Reply.event_id == event.id).limit(1)) is not None:
            continue
        deliveries = list(
            await session.scalars(
                select(AlertDelivery).where(AlertDelivery.event_id == event.id, AlertDelivery.kind == "alert")
            )
        )
        if not deliveries:
            continue
        notified = {d.member_id for d in deliveries}
        last_member = max(deliveries, key=lambda d: d.id).member_id
        mine = [d for d in deliveries if d.member_id == last_member]
        sent = [d.sent_at for d in mine if d.status == "sent" and d.sent_at]
        if sent:
            if min(sent) + timedelta(minutes=settings.handoff_minutes) > now:
                continue
        elif any(d.status == "pending" for d in mine):
            continue  # đang gửi, hoặc chờ hết giờ yên tĩnh của người đó
        # Không gửi được tới máy nào của người đó: chuyển ngay.
        # Thứ tự theo tuần lúc bố mẹ hỏi: qua thứ Hai giữa chừng cũng không đảo thứ tự của việc này.
        remaining = [m for m in ordered_children(settings, members, event.created_at) if m.id not in notified]
        child = next_child(remaining, now)
        if child is None:
            continue
        before = next((m for m in members if m.id == last_member), None)
        session.add_all(handoff_delivery(event, child, before, titles_for(family, members, event.asked_by)))
        moved += 1
    await session.flush()
    return moved


def claim_deliveries(event: Event, claimer: Member, notified: set[str], titles: Titles) -> list[AlertDelivery]:
    """Báo các con khác đã được báo việc này: đã có người nhận, khỏi gọi trùng."""
    return [
        AlertDelivery(
            family_id=event.family_id,
            member_id=member_id,
            event_id=event.id,
            channel="push",
            kind="claim",
            title=f"{claimer.display_name} đã nhận việc {titles.parent} nhờ",
            body=event.title,
            data={"type": "claim", "event_id": event.id},
            urgent=False,
        )
        for member_id in notified
        if member_id != claimer.id
    ]

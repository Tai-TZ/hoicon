"""Báo cho người nhà: ghi vào hàng đợi (outbox) trong cùng giao dịch với sự kiện, rồi một vòng chạy nền gửi đi.

Server khởi động lại giữa chừng thì cảnh báo vẫn nằm trong bảng và được gửi tiếp. Trạng thái gửi thật
(`events.alert_state`) được ghi lại để màn hình bố mẹ chỉ nói "đã báo con" khi đúng là đã báo được.
"""

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.clock import utcnow
from src.core.config import Settings
from src.db.models import AlertDelivery, Device, Event, Family, Member, PairingCode, Reply
from src.services import duty
from src.services.families import family_members, titles_for
from src.services.push import ExpoPushClient, PushError, PushMessage
from src.services.settings import FamilySettings, MemberSettings
from src.services.storage import FileStorage
from src.services.telegram import TelegramService
from src.services.titles import Titles

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 6
BATCH_SIZE = 50
MAINTENANCE_EVERY_SECONDS = 3600


def enqueue_event_alert(
    event: Event,
    members: list[Member],
    titles: Titles,
    kind: str = "alert",
    settings: FamilySettings | None = None,
    now: datetime | None = None,
) -> list[AlertDelivery]:
    """Báo cho mọi người con. Đỏ là khẩn (hiện cả khi máy bật chế độ Tập trung).

    Gia đình bật phân công thì việc không khẩn chỉ báo người trực trước (src/services/duty.py).
    """
    urgent = event.risk == "red"
    if kind == "alert" and settings is not None and duty.routes_in_turn(event, settings, members):
        first = duty.next_child(duty.ordered_children(settings, members, now or utcnow()), now or utcnow())
        members = [first] if first else []
    if kind == "escalation":
        title = f"{titles.Parent} vẫn đang chờ {titles.child} xem cảnh báo"
    elif urgent:
        title = f"Cảnh báo khẩn từ máy của {titles.parent}"
    else:
        title = f"{titles.Parent} nhờ {titles.child} xem giúp"
    deliveries = []
    for child in (m for m in members if m.role == "child"):
        channels = ["push", "telegram"] if child.telegram_chat_id else ["push"]
        for channel in channels:
            deliveries.append(
                AlertDelivery(
                    family_id=event.family_id,
                    member_id=child.id,
                    event_id=event.id,
                    channel=channel,
                    kind=kind,
                    title=title,
                    body=event.alert_summary or event.title,
                    data={"type": kind, "event_id": event.id},
                    urgent=urgent,
                )
            )
    if kind == "alert":
        event.alert_state = "pending" if deliveries else "failed"
    return deliveries


def enqueue_device_joined(joined: Member, members: list[Member], titles: Titles) -> list[AlertDelivery]:
    """Báo người con khi có máy mới vào gia đình: nếu không phải người nhà ghép thì biết ngay để gỡ."""
    who = titles.parent if joined.role == "parent" else joined.display_name
    return [
        AlertDelivery(
            family_id=joined.family_id,
            member_id=child.id,
            channel="push",
            kind="device",
            title="Có máy mới vào gia đình",
            body=f"Máy của {who} vừa vào Hỏi Con. Nếu không phải người nhà, vào mục Gia đình để gỡ ngay.",
            data={"type": "device", "member_id": joined.id},
            urgent=False,
        )
        for child in members
        if child.role == "child" and child.id != joined.id
    ]


def enqueue_reply(reply: Reply, members: list[Member], titles: Titles) -> list[AlertDelivery]:
    return [
        AlertDelivery(
            family_id=reply.family_id,
            member_id=parent.id,
            event_id=None,
            reply_id=reply.id,
            channel="push",
            kind="reply",
            title=f"{titles.Child} vừa trả lời",
            body=reply.text or f"{titles.Child} gửi lời nhắn bằng giọng nói. Mở Hỏi Con để nghe.",
            data={"type": "reply", "reply_id": reply.id, "event_id": reply.event_id},
            urgent=True,
        )
        for parent in members
        if parent.role == "parent"
    ]


class AlertDispatcher:
    def __init__(
        self,
        sessionmaker: async_sessionmaker[AsyncSession],
        settings: Settings,
        storage: FileStorage,
        push: ExpoPushClient | None,
        telegram: TelegramService | None,
    ) -> None:
        self.sessionmaker = sessionmaker
        self.settings = settings
        self.storage = storage
        self.push = push
        self.telegram = telegram
        self._wake = asyncio.Event()
        self._last_maintenance = 0.0
        # Việc nền khác chạy cùng vòng (nhân bản giọng…).
        self.extra_jobs: list[Callable[[], Awaitable[object]]] = []

    def wake(self) -> None:
        """Gọi sau khi ghi cảnh báo mới để gửi ngay, không chờ hết chu kỳ."""
        self._wake.set()

    async def run_forever(self) -> None:
        logger.info("Bắt đầu vòng gửi cảnh báo")
        while True:
            try:
                await self.run_once()
                for job in self.extra_jobs:
                    await job()
                if time.monotonic() - self._last_maintenance > MAINTENANCE_EVERY_SECONDS:
                    await self.maintenance()
                    self._last_maintenance = time.monotonic()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Vòng gửi cảnh báo lỗi, chạy lại ở chu kỳ sau")
            try:
                await asyncio.wait_for(self._wake.wait(), timeout=self.settings.worker_interval_seconds)
            except TimeoutError:
                pass
            self._wake.clear()

    async def run_once(self, now: datetime | None = None) -> int:
        now = now or utcnow()
        async with self.sessionmaker() as session:
            await self._escalate(session, now)
            await duty.hand_off(session, now)
            due = (
                await session.scalars(
                    select(AlertDelivery)
                    .where(AlertDelivery.status == "pending", AlertDelivery.next_attempt_at <= now)
                    .order_by(AlertDelivery.id)
                    .limit(BATCH_SIZE)
                    # Postgres: nhiều worker chạy song song không gửi trùng. SQLite bỏ qua mệnh đề này.
                    .with_for_update(skip_locked=True)
                )
            ).all()
            for delivery in due:
                if not delivery.urgent and (until := await self._quiet_until(session, delivery.member_id, now)):
                    # Giờ yên tĩnh của người nhận: việc không khẩn chờ tới sáng, không tính là một lần thử.
                    delivery.next_attempt_at = until
                    continue
                if delivery.channel == "telegram":
                    await self._deliver_telegram(session, delivery, now)
                else:
                    await self._deliver_push(session, delivery, now)
            await session.flush()
            for event_id in {d.event_id for d in due if d.event_id and d.kind == "alert"}:
                await self._refresh_event(session, event_id, now)
            await session.commit()
            return len(due)

    async def _quiet_until(self, session: AsyncSession, member_id: str, now: datetime) -> datetime | None:
        member = await session.get(Member, member_id)
        return MemberSettings.load(member.settings).quiet_until(now) if member else None

    async def _escalate(self, session: AsyncSession, now: datetime) -> None:
        """Cảnh báo Đỏ đã tới máy con mà sau vài phút chưa ai mở: nhắc lại một lần."""
        cutoff = now - timedelta(minutes=self.settings.escalate_after_minutes)
        events = await session.scalars(
            select(Event).where(
                Event.risk == "red",
                Event.alert_state == "delivered",
                Event.seen_at.is_(None),
                Event.escalated_at.is_(None),
                Event.created_at <= cutoff,
            )
        )
        for event in events:
            family = await session.get(Family, event.family_id)
            members = await family_members(session, event.family_id)
            titles = titles_for(family, members, event.asked_by)
            session.add_all(enqueue_event_alert(event, members, titles, kind="escalation"))
            event.escalated_at = now
        await session.flush()

    def _retry(self, delivery: AlertDelivery, error: str, retryable: bool, now: datetime) -> None:
        delivery.attempts += 1
        delivery.last_error = error[:500]
        if retryable and delivery.attempts < MAX_ATTEMPTS:
            delivery.next_attempt_at = now + timedelta(seconds=min(5 * 2**delivery.attempts, 600))
        else:
            delivery.status = "failed"
            logger.error("Gửi %s thất bại hẳn, delivery=%s: %s", delivery.channel, delivery.id, error)

    async def _deliver_push(self, session: AsyncSession, delivery: AlertDelivery, now: datetime) -> None:
        devices = (
            await session.scalars(
                select(Device).where(
                    Device.member_id == delivery.member_id, Device.revoked_at.is_(None), Device.push_token.is_not(None)
                )
            )
        ).all()
        if self.push is None or not self.settings.push_enabled or not devices:
            delivery.status = "skipped"
            delivery.last_error = "Người nhận chưa có máy bật thông báo"
            return
        messages = [
            PushMessage(d.push_token, delivery.title, delivery.body, delivery.data, delivery.urgent) for d in devices
        ]
        try:
            tickets = await self.push.send(messages)
        except PushError as e:
            self._retry(delivery, str(e), e.retryable, now)
            return
        for device, ticket in zip(devices, tickets, strict=False):
            if ticket.device_gone:
                # Máy đã gỡ app hoặc tắt thông báo: thôi gửi tới token này.
                device.push_token = None
        delivery.attempts += 1
        if any(ticket.ok for ticket in tickets):
            delivery.status = "sent"
            delivery.sent_at = now
        else:
            delivery.status = "failed"
            delivery.last_error = "; ".join(t.message or t.error or "lỗi" for t in tickets)[:500]

    async def _deliver_telegram(self, session: AsyncSession, delivery: AlertDelivery, now: datetime) -> None:
        member = await session.get(Member, delivery.member_id)
        if self.telegram is None or member is None or member.telegram_chat_id is None:
            delivery.status = "skipped"
            delivery.last_error = "Chưa nối Telegram"
            return
        event = await session.get(Event, delivery.event_id) if delivery.event_id else None
        image = await self.storage.get(event.image_key) if event and event.image_key else None
        family = await session.get(Family, delivery.family_id)
        members = await family_members(session, delivery.family_id)
        titles = titles_for(family, members, event.asked_by if event else None)
        try:
            await self.telegram.send_alert(
                member.telegram_chat_id, delivery.event_id or "", delivery.body, image, titles
            )
        except Exception as e:
            self._retry(delivery, str(e), True, now)
            return
        delivery.attempts += 1
        delivery.status = "sent"
        delivery.sent_at = now

    async def _refresh_event(self, session: AsyncSession, event_id: str, now: datetime) -> None:
        event = await session.get(Event, event_id)
        if event is None:
            return
        statuses = set(
            await session.scalars(
                select(AlertDelivery.status).where(AlertDelivery.event_id == event_id, AlertDelivery.kind == "alert")
            )
        )
        if "sent" in statuses:
            event.alert_state = "delivered"
            event.notified_at = event.notified_at or now
        elif statuses and statuses <= {"failed", "skipped"}:
            event.alert_state = "failed"

    async def maintenance(self, now: datetime | None = None) -> None:
        """Xoá ảnh quá hạn lưu và mã ghép máy đã hết hạn."""
        now = now or utcnow()
        async with self.sessionmaker() as session:
            cutoff = now - timedelta(days=self.settings.image_retention_days)
            events = await session.scalars(
                select(Event).where(Event.image_key.is_not(None), Event.created_at < cutoff).limit(500)
            )
            removed = 0
            for event in events:
                await self.storage.delete(event.image_key)
                event.image_key = None
                removed += 1
            # Lời nhắn thoại của câu trả lời cũng chỉ giữ chừng ấy ngày. Lời dặn thì giữ tới khi người con xoá.
            replies = await session.scalars(
                select(Reply).where(Reply.audio_key.is_not(None), Reply.created_at < cutoff).limit(500)
            )
            for reply in replies:
                await self.storage.delete(reply.audio_key)
                reply.audio_key = None
                removed += 1
            await session.execute(delete(PairingCode).where(PairingCode.expires_at < now - timedelta(days=1)))
            await session.commit()
            if removed:
                logger.info("Đã xoá %s ảnh, lời nhắn thoại quá %s ngày", removed, self.settings.image_retention_days)

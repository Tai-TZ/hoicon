"""Xác nhận uống thuốc: bố mẹ bấm "Đã uống" trên lời nhắc; quá giờ chưa bấm thì ghi bỏ lỡ; bỏ lỡ hai lần liền thì báo con.

Lịch lấy từ thuốc đã xác nhận trong tủ thuốc (cùng nguồn với GET /medications, máy bố mẹ đặt nhắc theo đó).
Mỗi người bố mẹ một lịch: thuốc của mẹ không nhắc ở máy bố, bố bấm "Đã uống" không tính cho mẹ. Đơn chưa rõ của ai
(nhà nhiều người, con chưa chọn) thì máy nào cũng hiện để không ai lỡ thuốc, nhưng không ghi bỏ lỡ.
Chỉ bắt đầu ghi bỏ lỡ sau lần đầu bố mẹ bấm "Đã uống" (xem `sweep`).
Giờ uống là giờ Việt Nam. Máy chủ chỉ biết bố mẹ đã bấm hay chưa, không biết bố mẹ có uống thật không,
nên câu báo con luôn nói "chưa bấm Đã uống", không nói "không uống thuốc".
"""

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import VIETNAM
from src.core.errors import AppError
from src.db.models import AlertDelivery, DoseLog, Family, Member, Prescription
from src.services import prescriptions
from src.services.families import family_members, label_of, members_with_devices
from src.services.settings import FamilySettings
from src.services.titles import cap

# Bấm "Đã uống" sớm hơn giờ uống tối đa chừng này (uống sớm một chút là chuyện thường).
EARLY_MINUTES = 60
# Bỏ lỡ chừng này lần liền thì báo con.
MISSED_STREAK = 2

SlotStatus = Literal["taken", "missed", "due", "upcoming"]


@dataclass
class Slot:
    time: str  # "HH:MM", giờ Việt Nam
    drugs: list[str] = field(default_factory=list)
    # Lúc sớm nhất có thuốc của người này trong giờ này được xác nhận: giờ uống trước lúc đó không tính là bỏ lỡ.
    # None: chỉ có thuốc chưa rõ của ai.
    since: datetime | None = None


@dataclass(frozen=True)
class SlotToday:
    member_id: str
    time: str
    drugs: list[str]
    status: SlotStatus
    recorded_at: datetime | None


def vietnam_day(now: datetime) -> date:
    return now.astimezone(VIETNAM).date()


def slot_at(day: date, clock: str) -> datetime:
    hour, minute = (int(part) for part in clock.split(":"))
    return datetime(day.year, day.month, day.day, hour, minute, tzinfo=VIETNAM)


def slots_of(confirmed: list[Prescription], member_id: str) -> list[Slot]:
    """Các giờ uống của một người, theo giờ trong ngày. `confirmed`: các đơn đang dùng của cả nhà."""
    slots: dict[str, Slot] = {}
    for prescription in confirmed:
        if not prescriptions.is_for(prescription, member_id):
            continue
        for item in prescription.items:
            if item.needs_review:
                continue
            for clock in item.times:
                slot = slots.setdefault(clock, Slot(time=clock))
                slot.drugs.append(" ".join(part for part in (item.drug, item.dose) if part))
                if prescription.member_id is None:
                    continue
                since = prescription.confirmed_at or prescription.created_at
                slot.since = since if slot.since is None else min(slot.since, since)
    return [slots[clock] for clock in sorted(slots)]


async def confirmed_prescriptions(session: AsyncSession, family_id: str) -> list[Prescription]:
    return await prescriptions.list_for_family(session, family_id, ["confirmed"])


async def logs_between(session: AsyncSession, family_id: str, first: date, last: date) -> list[DoseLog]:
    rows = await session.scalars(
        select(DoseLog)
        .where(DoseLog.family_id == family_id, DoseLog.day >= first, DoseLog.day <= last)
        .order_by(DoseLog.day.desc(), DoseLog.time.desc())
    )
    return list(rows)


async def record_taken(
    session: AsyncSession, family: Family, member: Member, clock: str, day: date | None, now: datetime
) -> DoseLog:
    """Bố mẹ bấm "Đã uống" cho một giờ uống hôm nay hoặc hôm qua. Bấm lại thì giữ lần đầu; đã ghi bỏ lỡ thì sửa thành đã uống."""
    today = vietnam_day(now)
    day = day or today
    if day not in (today, today - timedelta(days=1)):
        raise AppError(422, "Chỉ ghi được thuốc hôm nay hoặc hôm qua.")
    if clock not in {slot.time for slot in slots_of(await confirmed_prescriptions(session, family.id), member.id)}:
        raise AppError(404, "Không có giờ uống thuốc này trong tủ thuốc.")
    if now < slot_at(day, clock) - timedelta(minutes=EARLY_MINUTES):
        raise AppError(422, "Chưa tới giờ uống thuốc này.")
    log = await session.scalar(
        select(DoseLog).where(DoseLog.member_id == member.id, DoseLog.day == day, DoseLog.time == clock)
    )
    if log is None:
        log = DoseLog(family_id=family.id, day=day, time=clock, status="taken", member_id=member.id, recorded_at=now)
        session.add(log)
    elif log.status == "missed":
        log.status, log.recorded_at = "taken", now
    return log


async def today(
    session: AsyncSession, family_id: str, member_ids: list[str], now: datetime
) -> tuple[date, list[SlotToday]]:
    """Các giờ uống hôm nay của từng người trong `member_ids`."""
    day = vietnam_day(now)
    logs = {(log.member_id, log.time): log for log in await logs_between(session, family_id, day, day)}
    confirmed = await confirmed_prescriptions(session, family_id)
    result = []
    for member_id in member_ids:
        for slot in slots_of(confirmed, member_id):
            log = logs.get((member_id, slot.time))
            if log is not None:
                status: SlotStatus = "taken" if log.status == "taken" else "missed"
            else:
                status = "due" if now >= slot_at(day, slot.time) else "upcoming"
            result.append(SlotToday(member_id, slot.time, slot.drugs, status, log.recorded_at if log else None))
    return day, result


def _when(log: DoseLog, today_: date) -> str:
    if log.day == today_:
        return f"{log.time} hôm nay"
    if log.day == today_ - timedelta(days=1):
        return f"{log.time} hôm qua"
    return f"{log.time} ngày {log.day:%d/%m}"


def missed_alerts(family: Family, streak: list[DoseLog], members: list[Member], who: str) -> list[AlertDelivery]:
    """Báo mọi người con, không khẩn (chờ hết giờ yên tĩnh): quên bấm hai lần chưa phải chuyện cấp cứu."""
    newest = streak[0]
    times = " và ".join(_when(log, newest.day) for log in reversed(streak))
    return [
        AlertDelivery(
            family_id=family.id,
            member_id=child.id,
            channel="push",
            kind="dose",
            title=f"{cap(who)} chưa xác nhận uống thuốc",
            body=f"{cap(who)} chưa bấm “Đã uống” cho {len(streak)} lần thuốc liền nhau ({times}). "
            f"Bạn gọi hỏi thăm {who} nhé.",
            data={"type": "dose", "day": newest.day.isoformat(), "time": newest.time},
            urgent=False,
        )
        for child in members
        if child.role == "child"
    ]


async def sweep(session: AsyncSession, family: Family, now: datetime) -> None:
    """Ghi bỏ lỡ cho các giờ uống đã quá hạn mà chưa bấm; vừa đủ MISSED_STREAK lần liền thì báo con một lần."""
    settings = FamilySettings.load(family.settings)
    if not settings.dose_check_enabled:
        return
    confirmed = await confirmed_prescriptions(session, family.id)
    if not confirmed:
        return
    members = await family_members(session, family.id)
    # Bố mẹ chưa có máy thì không bấm được "Đã uống": ghi bỏ lỡ chỉ gây ồn.
    with_device = await members_with_devices(session, [m.id for m in members if m.role == "parent"])
    for parent in members:
        if parent.id in with_device:
            grace = timedelta(minutes=settings.dose_grace_minutes)
            await _sweep_parent(session, family, parent, slots_of(confirmed, parent.id), members, grace, now)


async def _sweep_parent(
    session: AsyncSession,
    family: Family,
    parent: Member,
    slots: list[Slot],
    members: list[Member],
    grace: timedelta,
    now: datetime,
) -> None:
    # Chỉ theo dõi từ lần đầu người này bấm "Đã uống": máy còn bản app cũ (chưa có nút) hay bố mẹ chưa
    # quen dùng nút thì mọi giờ uống đều thành bỏ lỡ, người con bị báo nhầm liên tục.
    started = await session.scalar(
        select(func.min(DoseLog.recorded_at)).where(DoseLog.member_id == parent.id, DoseLog.status == "taken")
    )
    if started is None:
        return
    day = vietnam_day(now)
    # Xét cả hôm qua: giờ uống 22:00 cộng 2 tiếng chờ thì sang ngày mới mới hết hạn.
    candidates = {
        (d, slot.time)
        for d in (day - timedelta(days=1), day)
        for slot in slots
        if slot.since is not None
        and slot_at(d, slot.time) >= max(slot.since, started)
        and now >= slot_at(d, slot.time) + grace
    }
    if not candidates:
        return
    logs = await logs_between(session, family.id, day - timedelta(days=1), day)
    logged = {(log.day, log.time) for log in logs if log.member_id == parent.id}
    who = label_of(family, parent, members)
    for d, clock in sorted(candidates - logged):
        session.add(DoseLog(family_id=family.id, member_id=parent.id, day=d, time=clock, status="missed"))
        await session.flush()
        recent = list(
            await session.scalars(
                select(DoseLog)
                .where(DoseLog.member_id == parent.id)
                .order_by(DoseLog.day.desc(), DoseLog.time.desc())
                .limit(MISSED_STREAK + 1)
            )
        )
        streak = recent[:MISSED_STREAK]
        just_reached = (
            len(streak) == MISSED_STREAK
            and all(log.status == "missed" for log in streak)
            and (len(recent) <= MISSED_STREAK or recent[MISSED_STREAK].status != "missed")
        )
        if just_reached and (streak[0].day, streak[0].time) == (d, clock):
            session.add_all(missed_alerts(family, streak, members, who))

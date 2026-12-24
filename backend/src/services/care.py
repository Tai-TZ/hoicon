"""Chăm từ xa cho người con bận: hỏi thăm mỗi sáng và bản tin buổi tối.

- Hỏi thăm: máy bố mẹ hỏi "Hôm nay {mẹ} thấy thế nào?" (Khoẻ / Hơi mệt / Không khoẻ). Bấm "Không khoẻ" thì báo con
  ngay; tới giờ hẹn chưa trả lời thì báo con gọi hỏi thăm. Chỉ áp dụng cho bố mẹ đã ghép máy.
- Bản tin: mỗi tối một thông báo ngắn cho từng người con: hôm nay bố mẹ hỏi gì, Hỏi Con đã trả lời được bao nhiêu,
  câu nào còn chờ, sáng nay khoẻ không, thuốc đã bấm "Đã uống" mấy lần, mai có hẹn gì. Người con nắm hết trong 30 giây.
  Hôm nay bố mẹ lại hỏi một chuyện đã hỏi trong tuần thì bản tin nhắc viết lời dặn (src/services/note_hints.py).
- Thuốc: xem src/services/doses.py. Thông tin cũ cần xem lại: src/services/info_review.py.
"""

import logging
import time as time_module
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.clock import VIETNAM, utcnow
from src.db.models import (
    AlertDelivery,
    Appointment,
    BloodPressure,
    Checkin,
    Device,
    DoseLog,
    Event,
    Family,
    Member,
    Reply,
)
from src.services import doses, info_review, note_hints
from src.services.families import family_members, label_of, titles_for
from src.services.settings import FamilySettings, MemberSettings
from src.services.titles import Titles

logger = logging.getLogger(__name__)

STATUS_WORDS = {"good": "khoẻ", "tired": "hơi mệt", "unwell": "không khoẻ", "missed": "chưa trả lời hỏi thăm"}
# Câu trả lời từ những nguồn này là Hỏi Con tự trả lời được, không phải làm phiền người con.
SELF_ANSWERED = ("note", "family", "rules", "llm")


def vietnam_day(now: datetime) -> date:
    return now.astimezone(VIETNAM).date()


def at_vietnam(day: date, clock: str) -> datetime:
    return datetime.combine(day, time.fromisoformat(clock), VIETNAM)


def checkin_alerts(
    member: Member, status: str, members: list[Member], titles: Titles, day: date
) -> list[AlertDelivery]:
    """Báo mọi người con: "không khoẻ" là khẩn (vượt giờ yên tĩnh), "chưa trả lời" thì không khẩn."""
    who = member.display_name if member.display_name != titles.parent else titles.Parent
    if status == "unwell":
        title, body, urgent = (
            f"{who} báo không khoẻ",
            f"Sáng nay {who} bấm “Không khoẻ”. Bạn gọi hỏi thăm ngay nhé.",
            True,
        )
    else:
        title = f"{who} chưa trả lời hỏi thăm"
        body = f"Sáng nay {who} chưa bấm trả lời câu hỏi thăm của Hỏi Con. Bạn gọi hỏi thăm nhé."
        urgent = False
    return [
        AlertDelivery(
            family_id=member.family_id,
            member_id=child.id,
            channel="push",
            kind="checkin",
            title=title,
            body=body,
            data={"type": "checkin", "member_id": member.id, "status": status, "day": day.isoformat()},
            urgent=urgent,
        )
        for child in members
        if child.role == "child"
    ]


async def record_checkin(session: AsyncSession, family: Family, member: Member, status: str, now: datetime) -> Checkin:
    """Bố mẹ trả lời hỏi thăm hôm nay. Trả lời lại trong ngày thì ghi đè; "missed" đã ghi thì thành đã trả lời."""
    day = vietnam_day(now)
    checkin = await session.scalar(select(Checkin).where(Checkin.member_id == member.id, Checkin.day == day))
    previous = checkin.status if checkin else None
    if checkin is None:
        checkin = Checkin(family_id=family.id, member_id=member.id, day=day, status=status)
        session.add(checkin)
    checkin.status = status
    checkin.answered_at = now
    if status == "unwell" and previous != "unwell":
        members = await family_members(session, family.id)
        session.add_all(checkin_alerts(member, status, members, titles_for(family, members, member.id), day))
    return checkin


async def checkins_since(session: AsyncSession, family_id: str, since: date) -> list[Checkin]:
    rows = await session.scalars(
        select(Checkin)
        .where(Checkin.family_id == family_id, Checkin.day >= since)
        .order_by(Checkin.day.desc(), Checkin.created_at)
    )
    return list(rows)


@dataclass
class Digest:
    day: date
    questions: int = 0
    answered_by_hoicon: int = 0
    forwarded: int = 0
    waiting: int = 0
    red_alerts: int = 0
    checkins: list[tuple[str, str, str]] = field(default_factory=list)  # (member_id, tên, trạng thái)
    doses_taken: int = 0
    doses_missed: int = 0
    doses: dict[str, tuple[int, int]] = field(default_factory=dict)  # cách gọi -> (đã bấm, chưa bấm)
    blood_pressures: int = 0
    note_hint: str | None = None
    note_hint_count: int = 0
    tomorrow: list[Appointment] = field(default_factory=list)
    text: str = ""


async def build_digest(session: AsyncSession, family: Family, day: date) -> Digest:
    members = await family_members(session, family.id)
    titles = titles_for(family, members)
    start = at_vietnam(day, "00:00")
    end = start + timedelta(days=1)
    events = list(
        await session.scalars(
            select(Event).where(Event.family_id == family.id, Event.created_at >= start, Event.created_at < end)
        )
    )
    replied = set(
        await session.scalars(
            select(Reply.event_id).where(Reply.family_id == family.id, Reply.event_id.in_([e.id for e in events]))
        )
    )
    digest = Digest(day=day, questions=len(events))
    for event in events:
        if event.risk == "red":
            digest.red_alerts += 1
        if event.needs_review:
            digest.forwarded += 1
            if event.id not in replied:
                digest.waiting += 1
        elif event.analyzer in SELF_ANSWERED:
            digest.answered_by_hoicon += 1
    names = {m.id: m.display_name for m in members}
    for checkin in await session.scalars(select(Checkin).where(Checkin.family_id == family.id, Checkin.day == day)):
        digest.checkins.append((checkin.member_id, names.get(checkin.member_id, titles.parent), checkin.status))
    for log in await session.scalars(select(DoseLog).where(DoseLog.family_id == family.id, DoseLog.day == day)):
        who = next((label_of(family, m, members) for m in members if m.id == log.member_id), titles.parent)
        taken, missed = digest.doses.get(who, (0, 0))
        if log.status == "taken":
            digest.doses_taken += 1
            digest.doses[who] = (taken + 1, missed)
        else:
            digest.doses_missed += 1
            digest.doses[who] = (taken, missed + 1)
    # Chỉ đếm số lần đo: con số là dữ liệu sức khoẻ, không đưa vào thông báo đi qua Expo, Apple, Google.
    digest.blood_pressures = (
        await session.scalar(
            select(func.count())
            .select_from(BloodPressure)
            .where(
                BloodPressure.family_id == family.id,
                BloodPressure.measured_at >= start,
                BloodPressure.measured_at < end,
            )
        )
        or 0
    )
    # Chỉ nhắc vào hôm bố mẹ lại hỏi, không nhắc tối nào cũng như nhau.
    for hint in await note_hints.hints(session, family.id, end):
        if hint.last_asked_at >= start:
            digest.note_hint, digest.note_hint_count = hint.question, hint.count
            break
    digest.tomorrow = list(
        await session.scalars(
            select(Appointment)
            .where(
                Appointment.family_id == family.id,
                Appointment.starts_at >= end,
                Appointment.starts_at < end + timedelta(days=1),
            )
            .order_by(Appointment.starts_at)
        )
    )
    digest.text = digest_text(digest, titles)
    return digest


def digest_text(d: Digest, t: Titles) -> str:
    parts = []
    if d.questions:
        asked = f"Hôm nay {t.parent} hỏi {d.questions} câu"
        detail = []
        if d.answered_by_hoicon:
            detail.append(f"Hỏi Con đã trả lời {d.answered_by_hoicon}")
        if d.waiting:
            detail.append(f"{d.waiting} câu còn chờ bạn")
        elif d.forwarded:
            detail.append("các câu chuyển cho bạn đã có người trả lời")
        parts.append(asked + (": " + ", ".join(detail) if detail else "") + ".")
    else:
        parts.append(f"Hôm nay {t.parent} chưa hỏi gì.")
    if d.red_alerts:
        parts.append(f"Có {d.red_alerts} cảnh báo khẩn, bạn mở app xem lại nhé.")
    for _, name, status in d.checkins:
        who = t.Parent if name == t.parent else name
        parts.append(f"Sáng nay {who} {STATUS_WORDS[status]}.")
    for who, (taken, missed) in sorted(d.doses.items()):
        dose = f"Thuốc: {who} đã bấm “Đã uống” {taken} lần"
        parts.append(dose + (f", {missed} lần chưa bấm." if missed else "."))
    if d.blood_pressures:
        parts.append(f"{t.Parent} đo huyết áp {d.blood_pressures} lần, bạn mở app xem số nhé.")
    if d.note_hint:
        parts.append(
            f"{t.Parent} lại hỏi “{d.note_hint}” ({d.note_hint_count} lần trong tuần). "
            "Bạn viết lời dặn để Hỏi Con trả lời thay nhé."
        )
    for appointment in d.tomorrow[:2]:
        parts.append(f"Mai {appointment.starts_at.astimezone(VIETNAM):%H:%M} {appointment.title}.")
    return " ".join(parts)


@dataclass(frozen=True)
class Today:
    """Dữ liệu dùng chung cho một lượt quét mọi gia đình."""

    day: date
    families: list[Family]
    members: dict[str, list[Member]]  # theo gia đình
    paired: set[str]  # người đang có máy
    answered: set[str]  # người đã có dòng hỏi thăm hôm nay
    tracking_doses: set[str]  # gia đình đã từng bấm "Đã uống"


class CareWorker:
    """Chạy trong vòng nền: ghi "chưa trả lời hỏi thăm" và thuốc chưa bấm "Đã uống" khi quá giờ,
    và gửi bản tin buổi tối đúng giờ từng người con."""

    # Việc tính theo phút, không cần quét mọi gia đình mỗi vòng 2 giây của bộ gửi cảnh báo.
    EVERY_SECONDS = 60
    # Nhắc xem lại thông tin cũ: xét mỗi gia đình một lần mỗi ngày, sau giờ này (giờ Việt Nam).
    REVIEW_AT = "10:00"

    def __init__(self, sessionmaker: async_sessionmaker[AsyncSession]) -> None:
        self.sessionmaker = sessionmaker
        self._last_run = -float("inf")
        # Gia đình nào đã xét thông tin cũ trong ngày nào. Khởi động lại thì xét lại, vô hại vì `info_review.sweep`
        # tự giới hạn số lần nhắc.
        self._reviewed_on: dict[str, date] = {}

    async def run_once(self, now: datetime | None = None) -> None:
        if now is None:
            if time_module.monotonic() - self._last_run < self.EVERY_SECONDS:
                return
            self._last_run = time_module.monotonic()
        now = now or utcnow()
        async with self.sessionmaker() as session:
            today = await self._load(session, now)
            for family in today.families:
                await self._sweep_checkins(session, family, today, now)
                # Chưa ai bấm "Đã uống" lần nào thì `doses.sweep` cũng không làm gì.
                if family.id in today.tracking_doses:
                    await doses.sweep(session, family, now)
                await self._send_digests(session, family, today, now)
                await self._review_info(session, family, now)
            await session.commit()

    async def _load(self, session: AsyncSession, now: datetime) -> Today:
        """Đọc một lần cho mọi gia đình, thay vì hỏi cơ sở dữ liệu nhiều câu cho từng nhà mỗi phút."""
        day = vietnam_day(now)
        members: dict[str, list[Member]] = defaultdict(list)
        for member in await session.scalars(select(Member).order_by(Member.created_at)):
            members[member.family_id].append(member)
        return Today(
            day=day,
            families=list(await session.scalars(select(Family))),
            members=members,
            paired=set(await session.scalars(select(Device.member_id).where(Device.revoked_at.is_(None)).distinct())),
            answered=set(await session.scalars(select(Checkin.member_id).where(Checkin.day == day))),
            tracking_doses=set(
                await session.scalars(select(DoseLog.family_id).where(DoseLog.status == "taken").distinct())
            ),
        )

    async def _sweep_checkins(self, session: AsyncSession, family: Family, today: Today, now: datetime) -> None:
        settings = FamilySettings.load(family.settings)
        if not settings.checkin_enabled or now < at_vietnam(today.day, settings.checkin_deadline):
            return
        members = today.members[family.id]
        # Chỉ hỏi thăm bố mẹ đã có máy: chưa ghép máy thì "chưa trả lời" là chuyện đương nhiên, báo con chỉ gây ồn.
        silent = [m for m in members if m.role == "parent" and m.id in today.paired and m.id not in today.answered]
        for parent in silent:
            titles = titles_for(family, members, parent.id)
            session.add(Checkin(family_id=family.id, member_id=parent.id, day=today.day, status="missed"))
            session.add_all(checkin_alerts(parent, "missed", members, titles, today.day))

    async def _review_info(self, session: AsyncSession, family: Family, now: datetime) -> None:
        day = vietnam_day(now)
        if self._reviewed_on.get(family.id) == day or now < at_vietnam(day, self.REVIEW_AT):
            return
        self._reviewed_on[family.id] = day
        await info_review.sweep(session, family, now)

    async def _send_digests(self, session: AsyncSession, family: Family, today: Today, now: datetime) -> None:
        day = today.day
        members = today.members[family.id]
        due = [
            m
            for m in members
            if m.role == "child"
            and m.last_digest_on != day
            and (s := MemberSettings.load(m.settings)).digest_enabled
            and now >= at_vietnam(day, s.digest_time)
        ]
        if not due:
            return
        digest = await build_digest(session, family, day)
        titles = titles_for(family, members)
        for child in due:
            child.last_digest_on = day
            session.add(
                AlertDelivery(
                    family_id=family.id,
                    member_id=child.id,
                    channel="push",
                    kind="digest",
                    title=f"Hôm nay của {titles.parent}",
                    body=digest.text,
                    data={"type": "digest", "day": day.isoformat()},
                    urgent=False,
                )
            )

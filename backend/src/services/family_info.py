"""Thông tin gia đình do người con ghi: hồ sơ của bố mẹ, danh bạ tin cậy, lịch hẹn.

Hỏi Con trả lời ngay từ đây, không cần AI: "số bác sĩ Hùng", "mẹ dị ứng thuốc gì", "mai có lịch khám không".
Chỉ trả lời khi câu hỏi không có dấu hiệu lừa đảo nào: kẻ gian hay nhắc tên người quen ("bác sĩ Hùng bảo chuyển tiền"),
và Hỏi Con không được vô tình xác nhận cho chúng.
"""

import json
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import VIETNAM, WEEKDAYS, utcnow
from src.core.security import Cipher
from src.db.models import Appointment, FamilyContact, Member
from src.services.analysis.names import name_key, names_person, says_word
from src.services.analysis.result import Analysis
from src.services.analysis.text import fold, lower
from src.services.notes import GENERIC, tokens
from src.services.titles import Titles


class Profile(BaseModel):
    birth_year: int | None = Field(default=None, ge=1900, le=2100)
    address: str = Field(default="", max_length=200)
    health_conditions: str = Field(default="", max_length=300)
    allergies: str = Field(default="", max_length=300)
    blood_type: str = Field(default="", max_length=5)
    hospital: str = Field(default="", max_length=200)
    insurance: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=500)
    updated_at: datetime | None = None


def load_profile(member: Member, cipher: Cipher) -> Profile:
    if not member.profile_enc:
        return Profile()
    try:
        return Profile.model_validate(json.loads(cipher.decrypt_text(member.profile_enc)))
    except (ValueError, ValidationError):
        # Khoá server đã đổi hoặc dữ liệu hỏng: coi như chưa có hồ sơ thay vì làm hỏng cả request.
        return Profile()


def save_profile(member: Member, profile: Profile, cipher: Cipher) -> Profile:
    saved = profile.model_copy(update={"updated_at": utcnow()})
    member.profile_enc = cipher.encrypt_text(saved.model_dump_json())
    member.profile_updated_at = saved.updated_at
    return saved


async def contacts_of(session: AsyncSession, family_id: str) -> list[FamilyContact]:
    rows = await session.scalars(
        select(FamilyContact)
        .where(FamilyContact.family_id == family_id)
        .order_by(FamilyContact.position, FamilyContact.created_at)
    )
    return list(rows)


async def appointments_between(
    session: AsyncSession, family_id: str, start: datetime, end: datetime
) -> list[Appointment]:
    rows = await session.scalars(
        select(Appointment)
        .where(Appointment.family_id == family_id, Appointment.starts_at >= start, Appointment.starts_at < end)
        .order_by(Appointment.starts_at)
    )
    return list(rows)


# ---------------------------------------------------------------- trả lời từ thông tin gia đình


@dataclass(frozen=True)
class FamilyContext:
    asker: Member
    members: list[Member]
    contacts: list[FamilyContact]
    profiles: dict[str, Profile]  # member_id -> hồ sơ (chỉ bố mẹ)
    appointments: list[Appointment]  # từ hôm qua tới vài tuần tới
    titles: dict[str, str] = field(default_factory=dict)  # member_id -> "mẹ", "bố"… (chỉ bố mẹ)


@dataclass(frozen=True)
class CallTarget:
    name: str
    phone: str


@dataclass(frozen=True)
class FamilyAnswer:
    analysis: Analysis
    call: CallTarget | None = None


CALL_WORDS = frozenset({"so", "dien", "thoai", "sdt", "goi", "lien", "lac"})


def _has(folded: str, phrases: tuple[str, ...]) -> bool:
    padded = f" {' '.join(folded.split())} "
    return any(f" {p} " in padded for p in phrases)


def _phone_text(phone: str) -> str:
    """0912345678 -> "0912 345 678": đọc to rõ từng cụm."""
    return f"{phone[:4]} {phone[4:7]} {phone[7:]}" if len(phone) == 10 else phone


def _answer(title: str, answer: str, actions: list[str] | None = None) -> Analysis:
    return Analysis(kind="other", risk="green", confidence=0.9, title=title, answer=answer, actions=actions or [])


def _match_contacts(text: str, ctx: FamilyContext) -> list[CallTarget]:
    asked = set(tokens(text))
    if not asked & CALL_WORDS:
        return []
    content = asked - CALL_WORDS - GENERIC
    people = [(c.name, c.relation, c.phone) for c in ctx.contacts] + [
        (m.display_name, "", m.phone) for m in ctx.members if m.phone and m.id != ctx.asker.id
    ]
    exact, loose = [], []
    for name, relation, phone in people:
        name_words, relation_words = set(tokens(name)), set(tokens(relation))
        # Tên một chữ thì phải là chữ đứng riêng: "số tài khoản" không phải là hỏi số của Tài.
        key = name_key(name)
        if name_words and name_words <= asked and (" " in key or says_word(key, text)):
            exact.append(CallTarget(name, phone))
        elif content and content <= name_words | relation_words:
            loose.append(CallTarget(f"{relation} {name}".strip(), phone))
    return exact or loose


def _contact_answer(found: list[CallTarget], t: Titles) -> FamilyAnswer:
    if len(found) == 1:
        person = found[0]
        return FamilyAnswer(
            _answer(
                f"Số của {person.name}",
                f"Số của {person.name} là {_phone_text(person.phone)}. {t.Parent} bấm nút Gọi bên dưới là gọi được ngay.",
                [f"Gọi {person.name}"],
            ),
            person,
        )
    listed = "; ".join(f"{p.name}: {_phone_text(p.phone)}" for p in found[:4])
    return FamilyAnswer(_answer("Danh bạ gia đình", f"Trong danh bạ {t.child} ghi có: {listed}."))


# (từ khoá đã bỏ dấu, trường hồ sơ, tiêu đề)
PROFILE_QUESTIONS: tuple[tuple[tuple[str, ...], str, str], ...] = (
    (("di ung",), "allergies", "Dị ứng"),
    (("nhom mau",), "blood_type", "Nhóm máu"),
    (("benh nen", "bi benh gi", "mac benh gi", "benh man tinh"), "health_conditions", "Bệnh nền"),
    (("benh vien", "kham o dau", "phong kham", "kham benh o dau"), "hospital", "Nơi khám bệnh"),
    (("bao hiem y te", "bhyt", "the bao hiem"), "insurance", "Bảo hiểm y tế"),
    (("dia chi", "nha minh o dau", "so nha"), "address", "Địa chỉ nhà"),
)
AGE_QUESTIONS = ("bao nhieu tuoi", "may tuoi", "nam sinh", "sinh nam nao", "tuoi gi")


# Cả nhà ở chung nên lấy của ai cũng được; mọi mục khác là của riêng từng người.
SHARED_FIELDS = ("address",)


def _says_title(title: str, text: str) -> bool:
    """Câu có dấu thì phải đúng dấu: "ba lần" không phải là hỏi về bà."""
    words = set(re.findall(r"\w+", lower(text)))
    return title in words or (lower(text) == fold(text) and fold(title) in words)


def _profile_for(text: str, ctx: FamilyContext, field_name: str) -> tuple[Profile, str] | None:
    """(hồ sơ, tên cần nói rõ). Tên rỗng khi là hồ sơ của chính người hỏi.

    Dị ứng, nhóm máu của bố không bao giờ được đọc như của mẹ: hỏi về mình mà hồ sơ mình chưa ghi thì không trả lời.
    """
    names = {m.id: m.display_name for m in ctx.members}
    others = [member_id for member_id in ctx.profiles if member_id != ctx.asker.id]
    own_title = ctx.titles.get(ctx.asker.id)
    asked_about = [
        member_id
        for member_id in others
        if names_person(names[member_id], text)
        or ((title := ctx.titles.get(member_id)) and title != own_title and _says_title(title, text))
    ]
    if asked_about:
        candidates = asked_about
    elif ctx.asker.role == "parent":
        candidates = [ctx.asker.id, *(others if field_name in SHARED_FIELDS else [])]
    else:
        candidates = others
    for member_id in candidates:
        profile = ctx.profiles.get(member_id)
        if profile and getattr(profile, field_name):
            alone = member_id == ctx.asker.id or len(ctx.profiles) == 1 or field_name in SHARED_FIELDS
            return profile, "" if alone else names[member_id]
    return None


def _profile_answer(text: str, folded: str, ctx: FamilyContext, t: Titles, today: date) -> FamilyAnswer | None:
    for phrases, field_name, title in PROFILE_QUESTIONS:
        if _has(folded, phrases) and (found := _profile_for(text, ctx, field_name)):
            profile, name = found
            value = getattr(profile, field_name).strip().rstrip(".")
            whose = f" của {name}" if name else ""
            return FamilyAnswer(_answer(title, f"Theo hồ sơ{whose} {t.child} đã ghi: {value}."))
    if _has(folded, AGE_QUESTIONS) and (found := _profile_for(text, ctx, "birth_year")):
        profile, name = found
        age = today.year - (profile.birth_year or today.year)
        return FamilyAnswer(
            _answer(
                "Năm sinh",
                f"Theo hồ sơ {t.child} đã ghi, {name or t.parent} sinh năm {profile.birth_year}, năm nay {age} tuổi.",
            )
        )
    return None


# Phải là câu hỏi về lịch: "có nên đi khám không" là hỏi lời khuyên, không phải hỏi lịch hẹn.
APPOINTMENT_WORDS = (
    "lich kham",
    "lich hen",
    "tai kham",
    "co hen",
    "lich gi",
    "co lich",
    "hen kham",
    "hen gi",
    "bao gio di kham",
    "khi nao di kham",
    "hom nao di kham",
    "ngay nao kham",
)


def _window(folded: str, today: date) -> tuple[date, date, str]:
    """(ngày đầu, ngày sau ngày cuối, cách nói) theo câu hỏi; mặc định 7 ngày tới."""
    if _has(folded, ("hom nay",)):
        return today, today + timedelta(days=1), "hôm nay"
    if _has(folded, ("ngay kia",)):
        return today + timedelta(days=2), today + timedelta(days=3), "ngày kia"
    if _has(folded, ("ngay mai", "mai")):
        return today + timedelta(days=1), today + timedelta(days=2), "ngày mai"
    if _has(folded, ("tuan sau", "tuan toi")):
        start = today + timedelta(days=7 - today.weekday())
        return start, start + timedelta(days=7), "tuần sau"
    if _has(folded, ("tuan nay",)):
        return today, today + timedelta(days=7 - today.weekday()), "tuần này"
    return today, today + timedelta(days=7), "trong bảy ngày tới"


def _when(at: datetime) -> str:
    local = at.astimezone(VIETNAM)
    return f"{WEEKDAYS[local.weekday()]} {local.day}/{local.month} lúc {local:%H:%M}"


def _appointment_answer(folded: str, ctx: FamilyContext, t: Titles, now: datetime) -> FamilyAnswer | None:
    if not _has(folded, APPOINTMENT_WORDS):
        return None
    today = now.astimezone(VIETNAM).date()
    first, last, period = _window(folded, today)
    start = datetime.combine(first, datetime.min.time(), VIETNAM)
    end = datetime.combine(last, datetime.min.time(), VIETNAM)
    mine = {ctx.asker.id, None} if ctx.asker.role == "parent" else None
    found = [
        a
        for a in ctx.appointments
        if start <= a.starts_at < end
        and a.starts_at >= now - timedelta(hours=2)
        and (mine is None or a.member_id in mine)
    ]
    if not found:
        # Chỉ nói chắc về những gì đã ghi: lịch hẹn chưa được ghi thì Hỏi Con không biết.
        return FamilyAnswer(_answer("Lịch hẹn", f"Trong lịch {t.child} đã ghi, {t.parent} không có hẹn nào {period}."))
    lines = [f"{_when(a.starts_at)}: {a.title}" + (f", ở {a.place}" if a.place else "") for a in found[:3]]
    more = f" Còn {len(found) - 3} lịch nữa." if len(found) > 3 else ""
    return FamilyAnswer(_answer("Lịch hẹn", ". ".join(lines) + "." + more))


def answer_from_family(text: str | None, ctx: FamilyContext, t: Titles, now: datetime) -> FamilyAnswer | None:
    if not text:
        return None
    folded = fold(text)
    if found := _match_contacts(text, ctx):
        return _contact_answer(found, t)
    if appointment := _appointment_answer(folded, ctx, t, now):
        return appointment
    return _profile_answer(text, folded, ctx, t, now.astimezone(VIETNAM).date())


def context_lines(ctx: FamilyContext, t: Titles) -> list[str]:
    """Thông tin gia đình đưa vào ngữ cảnh cho LLM (chỉ khi gia đình bật LLM)."""
    lines = [f"- {c.relation or 'Người quen'} {c.name}: {c.phone}" for c in ctx.contacts]
    for member_id, profile in ctx.profiles.items():
        name = next((m.display_name for m in ctx.members if m.id == member_id), t.parent)
        # Nói rõ của ai để trợ lý không lấy dị ứng của bố trả lời cho mẹ.
        whose = "người đang hỏi" if member_id == ctx.asker.id else ctx.titles.get(member_id, t.parent)
        facts = [
            f"{label}: {value}"
            for label, value in (
                ("bệnh nền", profile.health_conditions),
                ("dị ứng", profile.allergies),
                ("nơi khám", profile.hospital),
            )
            if value
        ]
        if facts:
            lines.append(f"- Hồ sơ {name} ({whose}): " + "; ".join(facts))
    lines += [f"- Lịch hẹn {_when(a.starts_at)}: {a.title}" for a in ctx.appointments[:5]]
    return lines

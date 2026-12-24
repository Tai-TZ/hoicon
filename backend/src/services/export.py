"""Bản dữ liệu gia đình cho người con tải về (C11): một trang HTML mở được trên mọi máy, đọc được, in được.

Có mọi thứ gia đình đã nhập hoặc đã hỏi, trừ ảnh và bản ghi âm. Không bao giờ có khoá đăng nhập, mã ghép máy,
mã thông báo của máy, mã giọng ở nhà cung cấp. Trang không có script và không tải gì từ nơi khác.
"""

from collections import defaultdict
from collections.abc import Iterable
from datetime import UTC, date, datetime
from html import escape

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import VIETNAM, utcnow
from src.core.security import Cipher
from src.db.models import Appointment, Checkin, DoseLog, Event, Family, FamilyNote, Member, Prescription, Reply
from src.services import blood_pressure, family_info
from src.services.care import STATUS_WORDS
from src.services.families import family_members, title_of
from src.services.titles import cap

BEGINNING = datetime(2000, 1, 1, tzinfo=UTC)
RISK_WORDS = {"red": "Đỏ (nguy hiểm)", "yellow": "Vàng (cần xem lại)", "green": "Xanh"}
PRESCRIPTION_WORDS = {"pending": "chưa xác nhận", "confirmed": "đang dùng", "archived": "đã cất"}
DOSE_WORDS = {"taken": "đã uống", "missed": "chưa bấm đã uống"}
PROFILE_LABELS = {
    "birth_year": "Năm sinh",
    "address": "Địa chỉ",
    "health_conditions": "Bệnh đang có",
    "allergies": "Dị ứng",
    "blood_type": "Nhóm máu",
    "hospital": "Nơi khám quen",
    "insurance": "Bảo hiểm y tế",
    "notes": "Ghi chú",
}

STYLE = """
  body { margin: 0; background: #FBF6EE; color: #1D2B3A; font: 17px/1.55 system-ui, -apple-system, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 28px 18px 56px; }
  h1 { font-size: 28px; line-height: 1.25; margin: 0 0 8px; }
  h2 { font-size: 21px; margin: 32px 0 8px; color: #0B6E69; }
  .meta { color: #5B514A; }
  .item { border-top: 1px solid #DDD3C4; padding: 10px 0; break-inside: avoid; }
  .item p { margin: 2px 0; white-space: pre-line; overflow-wrap: anywhere; }
  @media print { body { background: #FFFFFF; } }
"""


def _time(moment: datetime) -> str:
    return f"{moment.astimezone(VIETNAM):%H:%M %d/%m/%Y}"


def _day(day: date) -> str:
    return f"{day:%d/%m/%Y}"


def _item(title: str, *lines: str) -> str:
    body = "".join(f"<p>{escape(line)}</p>" for line in lines if line)
    return f'<div class="item"><p><strong>{escape(title)}</strong></p>{body}</div>'


def _section(title: str, items: Iterable[str]) -> str:
    return f"<h2>{escape(title)}</h2>\n{''.join(items) or '<p class=meta>Chưa có gì.</p>'}\n"


def _labelled(label: str, value: str) -> str:
    return f"{label}: {value}" if value else ""


async def _rows(session: AsyncSession, model, family_id: str, *order) -> list:
    return list(await session.scalars(select(model).where(model.family_id == family_id).order_by(*order)))


def _member(family: Family, member: Member, cipher: Cipher) -> str:
    profile = family_info.load_profile(member, cipher).model_dump(include=set(PROFILE_LABELS))
    return _item(
        member.display_name,
        cap(title_of(family, member) if member.role == "parent" else family.child_title),
        _labelled("Số điện thoại", member.phone or ""),
        *(_labelled(label, str(profile[key] or "")) for key, label in PROFILE_LABELS.items()),
    )


def _prescription(prescription: Prescription, names: dict[str, str]) -> str:
    drugs = (
        ", ".join(part for part in (item.drug, item.dose, " và ".join(item.times), item.note) if part)
        for item in prescription.items
    )
    status = PRESCRIPTION_WORDS[prescription.status]
    owner = names.get(prescription.member_id or "", "chưa rõ")
    return _item(prescription.title, f"Của: {owner}", f"Ghi lúc {_time(prescription.created_at)}, {status}", *drugs)


def _event(event: Event, names: dict[str, str], replies: list[Reply]) -> str:
    who = names.get(event.asked_by or "", "")
    return _item(
        event.question_text or "(gửi ảnh)",
        " ".join(part for part in (who, f"hỏi lúc {_time(event.created_at)}") if part),
        _labelled("Chữ đọc được trong ảnh", event.image_text or ""),
        f"Mức: {RISK_WORDS[event.risk]}",
        f"{'Trợ lý AI trả lời, có thể sai' if event.analyzer == 'llm' else 'Hỏi Con trả lời'}: {event.answer}",
        *(_reply_line(reply) for reply in replies),
    )


def _reply_line(reply: Reply) -> str:
    return f"{reply.from_name} nhắn lúc {_time(reply.created_at)}: {reply.text or '(lời nhắn thoại)'}"


async def render(session: AsyncSession, family: Family, cipher: Cipher, now: datetime | None = None) -> str:
    members = await family_members(session, family.id)
    names = {m.id: m.display_name for m in members}
    contacts = await family_info.contacts_of(session, family.id)
    appointments = await _rows(session, Appointment, family.id, Appointment.starts_at.desc())
    prescriptions = await _rows(session, Prescription, family.id, Prescription.created_at.desc())
    doses = await _rows(session, DoseLog, family.id, DoseLog.day.desc(), DoseLog.time)
    pressures = await blood_pressure.entries_since(session, family.id, BEGINNING, cipher)
    checkins = await _rows(session, Checkin, family.id, Checkin.day.desc())
    notes = await _rows(session, FamilyNote, family.id, FamilyNote.updated_at.desc())
    events = await _rows(session, Event, family.id, Event.created_at.desc())
    replies: dict[str | None, list[Reply]] = defaultdict(list)
    for reply in await _rows(session, Reply, family.id, Reply.id):
        replies[reply.event_id].append(reply)

    dose_days: dict[date, list[str]] = defaultdict(list)
    for dose in doses:
        who = f"{names[dose.member_id]} " if dose.member_id in names else ""
        dose_days[dose.day].append(f"{who}{dose.time} {DOSE_WORDS[dose.status]}")

    sections = [
        _section("Người trong gia đình", (_member(family, m, cipher) for m in members)),
        _section(
            "Danh bạ tin cậy",
            (_item(c.name, c.relation, c.phone, "Gọi khi khẩn cấp" if c.emergency else "", c.note) for c in contacts),
        ),
        _section(
            "Lịch hẹn",
            (
                _item(a.title, _time(a.starts_at), names.get(a.member_id or "", ""), a.place, a.note)
                for a in appointments
            ),
        ),
        _section("Đơn thuốc", (_prescription(p, names) for p in prescriptions)),
        _section("Nhật ký uống thuốc", (_item(_day(day), ", ".join(lines)) for day, lines in dose_days.items())),
        _section(
            "Sổ huyết áp",
            (
                _item(
                    f"{e.reading.systolic}/{e.reading.diastolic} mmHg",
                    f"{names[e.row.member_id]} đo lúc {_time(e.row.measured_at)}",
                    _labelled("Nhịp tim", str(e.reading.pulse or "")),
                    "Có báo dấu hiệu nguy hiểm" if e.reading.symptoms else "",
                )
                for e in pressures
            ),
        ),
        _section(
            "Hỏi thăm mỗi sáng",
            (_item(_day(c.day), f"{names[c.member_id]}: {STATUS_WORDS[c.status].capitalize()}") for c in checkins),
        ),
        _section("Lời con dặn", (_item(n.question, n.answer, f"Sửa lúc {_time(n.updated_at)}") for n in notes)),
        _section("Câu hỏi và trả lời", (_event(e, names, replies[e.id]) for e in events)),
        _section("Lời nhắn khác", (_item(_reply_line(reply)) for reply in replies[None])),
    ]
    return f"""<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dữ liệu gia đình trong Hỏi Con</title>
<style>{STYLE}</style>
</head>
<body>
<main>
<h1>Dữ liệu gia đình trong Hỏi Con</h1>
<p class="meta">Tạo lúc {_time(now or utcnow())}, giờ Việt Nam. Bản này không kèm ảnh và bản ghi âm.</p>
<p>Tệp này có số điện thoại và thông tin sức khoẻ của gia đình. Chỉ gửi cho người bạn tin cậy.</p>
{"".join(sections)}</main>
</body>
</html>
"""

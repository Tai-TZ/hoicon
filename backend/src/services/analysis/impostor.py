"""Số lạ xưng người quen: tin nhắc tên một người trong danh bạ gia đình mà gửi từ số chưa lưu, hay báo vừa đổi số.

Chiêu chiếm Zalo hoặc giả con cháu, giả bác sĩ quen rất hay gặp. Hỏi Con biết số thật của người đó (người con đã
lưu), nên bảo bố mẹ gọi vào đúng số đã lưu để hỏi, thay vì gọi lại số trong tin.

Chỉ báo khi có cả hai: tên người quen, và dấu hiệu số lạ (một số điện thoại không có trong danh bạ gia đình, hoặc
câu kiểu "đổi số", "số mới"). Nhắc tên người quen một mình là chuyện bình thường.
"""

from dataclasses import dataclass

from src.services.analysis.indicators import extract
from src.services.analysis.text import Matcher, Text, any_match, fold, mentions

# Lời xưng hô, chức danh đứng trước tên (đã bỏ dấu): "Bác sĩ Hùng" thì tìm chữ "Hùng".
TITLE_WORDS = frozenset(
    "bac si bs co chu di cau mo thim duong anh chi em ong ba con chau thay hang xom ban nha thuoc phong kham".split()
)
NEW_NUMBER = tuple(
    Matcher.compile(p)
    for p in (
        "số lạ",
        "số mới",
        "số khác",
        "đổi số",
        "đổi sim",
        "lưu số này",
        "lưu lại số này",
        "mất điện thoại",
        "mất máy",
        "hỏng điện thoại",
        "điện thoại hỏng",
        "máy cũ hỏng",
    )
)


@dataclass(frozen=True)
class Person:
    name: str
    phone: str | None  # số người con đã lưu


@dataclass(frozen=True)
class Impostor:
    name: str
    saved_phone: str | None
    strange_phone: str | None  # số lạ có trong tin, nếu có


def name_key(name: str) -> str:
    """Phần tên riêng để tìm trong tin. Tên toàn chức danh ("Chú Ba") thì tìm cả cụm."""
    words = name.split()
    kept = [w for w in words if fold(w) not in TITLE_WORDS]
    return " ".join(kept or words)


def find(text: str | None, people: list[Person], family_phones: frozenset[str]) -> Impostor | None:
    if not text or not people:
        return None
    t = Text.of(text)
    strange = [i.value for i in extract(text) if i.kind == "phone" and i.value not in family_phones]
    if not strange and not any_match(NEW_NUMBER, t):
        return None
    for person in people:
        key = name_key(person.name)
        if key and mentions(key, t):
            return Impostor(person.name, person.phone, strange[0] if strange else None)
    return None

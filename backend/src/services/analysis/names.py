"""Tìm tên người trong câu mà không nhầm với chữ thường: "tài khoản" không phải là Tài, "xác minh" không phải là Minh."""

import re
import unicodedata

from src.knowledge.name_words import AMBIGUOUS_NAMES, AMBIGUOUS_UNMARKED, COMMON_PHRASES
from src.services.analysis.text import Text, fold, lower, mentions, phrase_regex

# Lời xưng hô, chức danh đứng trước tên (đã bỏ dấu): "Bác sĩ Hùng" thì tìm chữ "Hùng".
TITLE_WORDS = frozenset(
    "bac si bs co chu di cau mo thim duong anh chi em ong ba con chau thay hang xom ban nha thuoc phong kham".split()
)

_PHRASES = {lower(p.strip()) for line in COMMON_PHRASES.values() for p in line.split(",")}
_COMMON = re.compile(
    # Cụm dài trước: "chứng minh thư" phải được bỏ cả cụm, không chỉ "chứng minh".
    "|".join(phrase_regex(p) for p in sorted(_PHRASES | {fold(p) for p in _PHRASES}, key=len, reverse=True)),
    re.IGNORECASE,
)


def name_key(name: str) -> str:
    """Phần tên riêng để tìm trong tin. Tên toàn chức danh ("Chú Ba") thì tìm cả cụm."""
    words = name.split()
    kept = [w for w in words if fold(w) not in TITLE_WORDS]
    return " ".join(kept or words)


def without_common_phrases(text: str) -> str:
    """Bỏ các cụm thường ngày có chữ trùng với tên người."""
    # Dấu phẩy, không phải khoảng trắng: để hai chữ hai bên cụm vừa bỏ không dính thành một cụm mới.
    return _COMMON.sub(" , ", unicodedata.normalize("NFC", text))


def names_person(name: str, text: str) -> bool:
    """Câu có nhắc tới người tên `name` (tên như trong danh bạ, có thể kèm chức danh)."""
    key = name_key(name)
    if not key:
        return False
    whole = Text.of(text)
    if " " in key:
        return mentions(key, whole)  # hai chữ trở lên ("Thu Hà", "Công an phường") đã đủ rõ
    rest = Text.of(without_common_phrases(text))
    unmarked = whole.lower == whole.folded
    if lower(key) not in AMBIGUOUS_NAMES and not (unmarked and fold(key) in AMBIGUOUS_UNMARKED):
        return mentions(key, rest)
    # Tên trùng chữ thường: phải có cả chức danh như trong danh bạ ("Bác Năm"), hoặc lời xưng tên.
    claims = [f"{key} đây", f"tên {key}", f"tên là {key}"]
    if " " in name.strip():
        claims.append(name)
    return any(mentions(claim, rest) for claim in claims)


def says_word(word: str, text: str) -> bool:
    """Câu có đúng chữ này, ngoài các cụm thường ngày. Từng chữ được viết không dấu ("Hung" là "Hùng"), nhưng chữ có
    dấu khác thì không phải ("tại" không phải là "Tài")."""
    return bool({lower(word), fold(word)} & set(re.findall(r"\w+", lower(without_common_phrases(text)))))

"""So khớp tiếng Việt: chịu được cả khi gõ không dấu, nhưng không nhầm "gấp" với "gặp"."""

import re
import unicodedata
from dataclasses import dataclass


def lower(text: str) -> str:
    return unicodedata.normalize("NFC", text).lower()


def fold(text: str) -> str:
    """Bỏ dấu: "Chuyển tiền" -> "chuyen tien"."""
    decomposed = unicodedata.normalize("NFD", lower(text)).replace("đ", "d")
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def _phrase_regex(phrase: str) -> str:
    words = [re.escape(word) for word in phrase.split()]
    return r"(?<!\w)" + r"\s+".join(words) + r"(?!\w)"


@dataclass(frozen=True)
class Matcher:
    """Một mẫu đã biên dịch. Xem quy ước viết mẫu ở đầu src/knowledge/scams.py."""

    marked: re.Pattern[str]
    folded: re.Pattern[str] | None

    @classmethod
    def compile(cls, pattern: str) -> "Matcher":
        if pattern.startswith("re:"):
            return cls(re.compile(pattern[3:]), None)
        marked = re.compile(_phrase_regex(lower(pattern)))
        # Mẫu nhiều chữ đủ dài để bỏ dấu không gây nhầm; mẫu một chữ thì chỉ khớp khi có dấu.
        folded = (
            re.compile(_phrase_regex(fold(pattern))) if " " in pattern.strip() or pattern == fold(pattern) else None
        )
        return cls(marked, folded)

    def search(self, text: "Text") -> bool:
        return bool(self.marked.search(text.lower) or (self.folded and self.folded.search(text.folded)))


@dataclass(frozen=True)
class Text:
    lower: str
    folded: str

    @classmethod
    def of(cls, raw: str) -> "Text":
        return cls(lower(raw), fold(raw))


def mentions(phrase: str, text: Text) -> bool:
    """Câu có nhắc tới cụm này (tên người). So đúng dấu; chỉ so không dấu khi cả câu được gõ không dấu,
    để tên "Lan" không khớp nhầm chữ "lần"."""
    if re.search(_phrase_regex(lower(phrase)), text.lower):
        return True
    return text.lower == text.folded and bool(re.search(_phrase_regex(fold(phrase)), text.folded))


def any_match(matchers: tuple[Matcher, ...], text: Text) -> bool:
    return any(m.search(text) for m in matchers)

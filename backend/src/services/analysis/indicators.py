"""Tách số điện thoại, tên miền, số tài khoản ra khỏi tin nhắn để tra kho lừa đảo cộng đồng."""

import re
from dataclasses import dataclass
from typing import Literal

from src.core.phone import normalize_phone

IndicatorKind = Literal["phone", "url", "bank_account"]

PHONE_PATTERN = re.compile(r"(?<![\d+])(?:\+?84|0)(?:[\s.\-]?\d){8,10}(?!\d)")
URL_PATTERN = re.compile(
    r"(?:https?://|www\.)[^\s<>\"']+"
    r"|\b[a-z0-9][a-z0-9\-]*(?:\.[a-z0-9\-]+)*\.(?:com|vn|net|org|info|xyz|top|online|site|club|shop|io|me|cc|tk|"
    r"link|app|live|asia|biz|pro|vip)\b(?:/[^\s<>\"']*)?",
    re.IGNORECASE,
)
_ACCOUNT = re.compile(
    r"(?<!\w)(?:stk|số tài khoản|so tai khoan|tài khoản|tai khoan|tk)\s*(?:số|so)?\s*[:.]?\s*((?:\d[\s.\-]?){6,19}\d)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Indicator:
    kind: IndicatorKind
    value: str


def url_host(raw: str) -> str | None:
    value = raw.strip().lower().rstrip(".,;:!?)]}")
    value = re.sub(r"^[a-z]+://", "", value)
    host = value.split("/", 1)[0].split("?", 1)[0].split(":", 1)[0]
    host = host.removeprefix("www.")
    return host if "." in host and re.fullmatch(r"[a-z0-9.\-]+", host) else None


def normalize_account(raw: str) -> str | None:
    digits = re.sub(r"\D", "", raw)
    return digits if 6 <= len(digits) <= 20 else None


def extract(text: str | None) -> list[Indicator]:
    if not text:
        return []
    found: dict[Indicator, None] = {}
    for match in _ACCOUNT.finditer(text):
        if account := normalize_account(match.group(1)):
            found[Indicator("bank_account", account)] = None
    for match in PHONE_PATTERN.finditer(text):
        if phone := normalize_phone(match.group(0)):
            found[Indicator("phone", phone)] = None
    for match in URL_PATTERN.finditer(text):
        if host := url_host(match.group(0)):
            found[Indicator("url", host)] = None
    return list(found)


def classify(raw: str) -> Indicator | None:
    """Đoán một giá trị người dùng gõ vào ô tra cứu là số điện thoại, đường link hay số tài khoản."""
    value = raw.strip()
    if not value:
        return None
    if re.search(r"[a-zA-Z]", value):
        host = url_host(value)
        return Indicator("url", host) if host else None
    if phone := normalize_phone(value):
        return Indicator("phone", phone)
    if account := normalize_account(value):
        return Indicator("bank_account", account)
    return None

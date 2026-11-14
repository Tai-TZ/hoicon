"""Số điện thoại Việt Nam: đưa mọi cách viết về một dạng 0xxxxxxxxx để so sánh và tra cứu."""

import re

_SEPARATORS = re.compile(r"[\s.\-()]")
_VALID = re.compile(r"0\d{9,10}")
# Số khẩn cấp và tổng đài công được phép xuất hiện trong câu trả lời.
EMERGENCY_NUMBERS = frozenset({"111", "113", "114", "115"})


def normalize_phone(raw: str) -> str | None:
    """Trả số dạng 0xxxxxxxxx, hoặc None nếu không phải số điện thoại Việt Nam."""
    digits = _SEPARATORS.sub("", raw.strip())
    if digits.startswith("+84"):
        digits = "0" + digits[3:]
    elif digits.startswith("84") and len(digits) in (11, 12):
        digits = "0" + digits[2:]
    return digits if _VALID.fullmatch(digits) else None

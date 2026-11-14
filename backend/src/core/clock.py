from datetime import UTC, datetime
from zoneinfo import ZoneInfo

VIETNAM = ZoneInfo("Asia/Ho_Chi_Minh")
WEEKDAYS = ["thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ nhật"]


def utcnow() -> datetime:
    return datetime.now(UTC)


def now_vietnam_text(now: datetime | None = None) -> str:
    """Ngày giờ Việt Nam dạng đọc to được, ví dụ "thứ Bảy, ngày 14/11/2026, 09:30"."""
    now = (now or utcnow()).astimezone(VIETNAM)
    return f"{WEEKDAYS[now.weekday()]}, ngày {now.day}/{now.month}/{now.year}, {now:%H:%M}"

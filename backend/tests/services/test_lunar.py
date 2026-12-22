from datetime import date

import pytest

from src.core.lunar import LunarDate, to_lunar
from tests.services.test_rules import run


@pytest.mark.parametrize(
    ("day", "expected"),
    [
        (date(2024, 2, 10), LunarDate(1, 1, 2024)),  # mùng 1 Tết
        (date(2025, 1, 29), LunarDate(1, 1, 2025)),
        (date(2026, 2, 17), LunarDate(1, 1, 2026)),
        (date(2027, 2, 6), LunarDate(1, 1, 2027)),
        (date(2007, 2, 17), LunarDate(1, 1, 2007)),  # Việt Nam ăn Tết trước Trung Quốc một ngày
        (date(2023, 3, 22), LunarDate(1, 2, 2023, leap=True)),
        (date(2025, 7, 25), LunarDate(1, 6, 2025, leap=True)),
        (date(2026, 9, 25), LunarDate(15, 8, 2026)),  # Trung thu
        (date(2026, 12, 22), LunarDate(14, 11, 2026)),
    ],
)
def test_known_dates(day, expected):
    assert to_lunar(day) == expected


@pytest.mark.parametrize("text", ["Hôm nay là mùng mấy rồi con", "hôm nay âm lịch ngày bao nhiêu"])
def test_asking_the_lunar_date_is_answered_at_once(text):
    result = run(text)
    assert result.risk == "green" and "âm lịch" in result.answer

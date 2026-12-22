"""Đổi ngày dương sang âm lịch Việt Nam (múi giờ +7), tính tại chỗ, không cần mạng.

Theo thuật toán công khai của Hồ Ngọc Đức (dựa trên Jean Meeus, "Astronomical Algorithms").
App có bản TypeScript tương ứng: app/src/lib/lunar.ts; hai bên thử trên cùng các ngày mốc.
"""

from dataclasses import dataclass
from datetime import date
from math import floor, pi, sin

VIETNAM_OFFSET_DAYS = 7 / 24
SYNODIC_MONTH = 29.530588853
# Ngày Julius của 01/01/0001 theo lịch Gregory là 1721426, còn `date.toordinal()` của ngày đó là 1.
ORDINAL_TO_JULIAN = 1721425


@dataclass(frozen=True)
class LunarDate:
    day: int
    month: int
    year: int
    leap: bool = False

    def __str__(self) -> str:
        return f"ngày {self.day} tháng {self.month}{' nhuận' if self.leap else ''} âm lịch"


def _new_moon_day(k: int) -> int:
    """Ngày Julius (giờ Việt Nam) có điểm sóc thứ k kể từ 01/01/1900."""
    t = k / 1236.85
    t2, t3 = t * t, t * t * t
    dr = pi / 180
    mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
    mean += 0.00033 * sin((166.56 + 132.87 * t - 0.009173 * t2) * dr)
    sun = (359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3) * dr
    moon = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3) * dr
    node = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3) * dr
    c = (0.1734 - 0.000393 * t) * sin(sun) + 0.0021 * sin(2 * sun)
    c += -0.4068 * sin(moon) + 0.0161 * sin(2 * moon) - 0.0004 * sin(3 * moon)
    c += 0.0104 * sin(2 * node) - 0.0051 * sin(sun + moon) - 0.0074 * sin(sun - moon)
    c += 0.0004 * sin(2 * node + sun) - 0.0004 * sin(2 * node - sun) - 0.0006 * sin(2 * node + moon)
    c += 0.0010 * sin(2 * node - moon) + 0.0005 * sin(2 * moon + sun)
    if t < -11:
        delta = 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3
    else:
        delta = -0.000278 + 0.000265 * t + 0.000262 * t2
    return floor(mean + c - delta + 0.5 + VIETNAM_OFFSET_DAYS)


def _sun_sector(julian: int) -> int:
    """Mặt trời đang ở cung nào (0 đến 11, mỗi cung 30 độ) lúc 0 giờ Việt Nam ngày đó."""
    t = (julian - 0.5 - VIETNAM_OFFSET_DAYS - 2451545.0) / 36525
    t2 = t * t
    dr = pi / 180
    m = (357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t * t2) * dr
    longitude = 280.46645 + 36000.76983 * t + 0.0003032 * t2
    longitude += (1.914600 - 0.004817 * t - 0.000014 * t2) * sin(m)
    longitude += (0.019993 - 0.000101 * t) * sin(2 * m) + 0.000290 * sin(3 * m)
    return floor((longitude * dr / pi * 6) % 12)


def _month_11(year: int) -> int:
    """Ngày đầu tháng 11 âm (tháng chứa Đông chí) của năm dương `year`."""
    offset = date(year, 12, 31).toordinal() + ORDINAL_TO_JULIAN - 2415021
    k = floor(offset / SYNODIC_MONTH)
    start = _new_moon_day(k)
    return _new_moon_day(k - 1) if _sun_sector(start) >= 9 else start


def _leap_offset(month_11: int) -> int:
    """Tháng nhuận là tháng thứ mấy kể từ tháng 11 âm: tháng đầu tiên không có trung khí."""
    k = floor((month_11 - 2415021.076998695) / SYNODIC_MONTH + 0.5)
    i = 1
    previous, current = -1, _sun_sector(_new_moon_day(k + i))
    while current != previous and i < 14:
        i += 1
        previous, current = current, _sun_sector(_new_moon_day(k + i))
    return i - 1


def to_lunar(day: date) -> LunarDate:
    julian = day.toordinal() + ORDINAL_TO_JULIAN
    k = floor((julian - 2415021.076998695) / SYNODIC_MONTH)
    month_start = _new_moon_day(k + 1)
    if month_start > julian:
        month_start = _new_moon_day(k)
    a11 = b11 = _month_11(day.year)
    if a11 >= month_start:
        lunar_year = day.year
        a11 = _month_11(day.year - 1)
    else:
        lunar_year = day.year + 1
        b11 = _month_11(day.year + 1)
    months = floor((month_start - a11) / 29)
    leap = False
    month = months + 11
    if b11 - a11 > 365:
        leap_at = _leap_offset(a11)
        if months >= leap_at:
            month = months + 10
            leap = months == leap_at
    if month > 12:
        month -= 12
    if month >= 11 and months < 4:
        lunar_year -= 1
    return LunarDate(julian - month_start + 1, month, lunar_year, leap)

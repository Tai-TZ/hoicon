/**
 * Đổi ngày dương sang âm lịch Việt Nam (múi giờ +7), tính ngay trên máy, không cần mạng.
 * Theo thuật toán công khai của Hồ Ngọc Đức. Bản Python tương ứng, có test: backend/src/core/lunar.py.
 */

export interface LunarDate {
  day: number;
  month: number;
  leap: boolean;
}

const OFFSET_DAYS = 7 / 24;
const SYNODIC_MONTH = 29.530588853;
const NEW_MOON_1900 = 2415021.076998695;
const { floor, sin, PI } = Math;
const RAD = PI / 180;

function julianDay(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / 86_400_000 + 2440588;
}

/** Ngày Julius (giờ Việt Nam) có điểm sóc thứ k kể từ 01/01/1900. */
function newMoonDay(k: number): number {
  const t = k / 1236.85;
  const t2 = t * t;
  const t3 = t2 * t;
  const mean =
    2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3 + 0.00033 * sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD);
  const sun = (359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3) * RAD;
  const moon = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3) * RAD;
  const node = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3) * RAD;
  const c =
    (0.1734 - 0.000393 * t) * sin(sun) +
    0.0021 * sin(2 * sun) -
    0.4068 * sin(moon) +
    0.0161 * sin(2 * moon) -
    0.0004 * sin(3 * moon) +
    0.0104 * sin(2 * node) -
    0.0051 * sin(sun + moon) -
    0.0074 * sin(sun - moon) +
    0.0004 * sin(2 * node + sun) -
    0.0004 * sin(2 * node - sun) -
    0.0006 * sin(2 * node + moon) +
    0.001 * sin(2 * node - moon) +
    0.0005 * sin(2 * moon + sun);
  // Chỉ dùng cho ngày hiện tại, nên bỏ nhánh hiệu chỉnh trước năm 800 của bản gốc.
  const delta = -0.000278 + 0.000265 * t + 0.000262 * t2;
  return floor(mean + c - delta + 0.5 + OFFSET_DAYS);
}

/** Mặt trời ở cung nào (0 đến 11) lúc 0 giờ Việt Nam ngày đó. */
function sunSector(julian: number): number {
  const t = (julian - 0.5 - OFFSET_DAYS - 2451545) / 36525;
  const t2 = t * t;
  const m = (357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2) * RAD;
  const longitude =
    280.46645 +
    36000.76983 * t +
    0.0003032 * t2 +
    (1.9146 - 0.004817 * t - 0.000014 * t2) * sin(m) +
    (0.019993 - 0.000101 * t) * sin(2 * m) +
    0.00029 * sin(3 * m);
  return floor((((longitude / 30) % 12) + 12) % 12);
}

/** Ngày đầu tháng 11 âm (tháng chứa Đông chí) của năm dương `year`. */
function month11(year: number): number {
  const k = floor((julianDay(year, 12, 31) - 2415021) / SYNODIC_MONTH);
  const start = newMoonDay(k);
  return sunSector(start) >= 9 ? newMoonDay(k - 1) : start;
}

/** Tháng nhuận là tháng thứ mấy kể từ tháng 11 âm: tháng đầu tiên không có trung khí. */
function leapOffset(start11: number): number {
  const k = floor((start11 - NEW_MOON_1900) / SYNODIC_MONTH + 0.5);
  let i = 1;
  let previous = -1;
  let current = sunSector(newMoonDay(k + i));
  while (current !== previous && i < 14) {
    i += 1;
    previous = current;
    current = sunSector(newMoonDay(k + i));
  }
  return i - 1;
}

/** `day`: YYYY-MM-DD theo giờ Việt Nam. */
export function toLunar(day: string): LunarDate {
  const [year, month, date] = day.split('-').map(Number);
  const julian = julianDay(year, month, date);
  const k = floor((julian - NEW_MOON_1900) / SYNODIC_MONTH);
  let monthStart = newMoonDay(k + 1);
  if (monthStart > julian) monthStart = newMoonDay(k);

  const thisYear = month11(year);
  const [from, to] = thisYear >= monthStart ? [month11(year - 1), thisYear] : [thisYear, month11(year + 1)];
  const months = floor((monthStart - from) / 29);
  let lunarMonth = months + 11;
  let leap = false;
  if (to - from > 365) {
    const leapAt = leapOffset(from);
    if (months >= leapAt) {
      lunarMonth = months + 10;
      leap = months === leapAt;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  return { day: julian - monthStart + 1, month: lunarMonth, leap };
}

/** "14 tháng 11 âm lịch", "mùng 1 tháng Giêng âm lịch". */
export function lunarLabel(day: string): string {
  const lunar = toLunar(day);
  const month = lunar.month === 1 ? 'Giêng' : lunar.month === 12 ? 'Chạp' : String(lunar.month);
  return `${lunar.day <= 10 ? 'mùng ' : ''}${lunar.day} tháng ${month}${lunar.leap ? ' nhuận' : ''} âm lịch`;
}

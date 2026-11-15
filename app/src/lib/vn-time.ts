import { minutesOf } from '@/lib/format';

/** Giờ hỏi thăm, bản tin… máy chủ tính theo giờ Việt Nam (UTC+7), không theo múi giờ đang đặt trên máy. */
const VN_OFFSET_MIN = 7 * 60;

const pad = (n: number) => String(n).padStart(2, '0');

/** Hôm nay (YYYY-MM-DD) và số phút từ 0 giờ theo giờ Việt Nam. */
export function vietnamNow(now: number = Date.now()): { day: string; minutes: number } {
  const d = new Date(now + VN_OFFSET_MIN * 60_000);
  return {
    day: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

/** Ngày YYYY-MM-DD lùi `back` ngày so với `day` (lịch, không phụ thuộc múi giờ). */
export function dayBefore(day: string, back: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d - back));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** "09:00" giờ Việt Nam → giờ, phút trên đồng hồ của máy, để đặt lời nhắc hằng ngày cho đúng lúc. */
export function vietnamClockToDevice(hhmm: string): { hour: number; minute: number } {
  const deviceOffset = -new Date().getTimezoneOffset();
  const local = (((minutesOf(hhmm) - VN_OFFSET_MIN + deviceOffset) % 1440) + 1440) % 1440;
  return { hour: Math.floor(local / 60), minute: local % 60 };
}

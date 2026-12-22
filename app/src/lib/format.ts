/** Định dạng ngày giờ kiểu Việt Nam, không phụ thuộc ngôn ngữ cài trên máy. */

const pad = (n: number) => String(n).padStart(2, '0');

function parse(iso: string): Date | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "14:02" */
export function clock(iso: string): string {
  const d = parse(iso);
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
}

/** "07:00" đọc thành "7 giờ" hoặc "7 giờ 30". */
export function spokenTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h)) return hhmm;
  return m ? `${h} giờ ${pad(m)}` : `${h} giờ`;
}

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** "20/11" (không thêm số 0, như cách viết thường ngày). */
export function dayMonth(iso: string): string {
  const d = parse(iso);
  return d ? `${d.getDate()}/${d.getMonth() + 1}` : '';
}

/** "Thứ Năm 20/11" */
export function weekdayLabel(iso: string): string {
  const d = parse(iso);
  return d ? `${WEEKDAYS[d.getDay()]} ${dayMonth(iso)}` : '';
}

/** "Hôm nay", "Ngày mai", hoặc "Thứ Năm 20/11". */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = parse(iso);
  if (!d) return '';
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(d) - start(now)) / 86_400_000);
  if (days === 0) return 'Hôm nay';
  if (days === 1) return 'Ngày mai';
  if (days === -1) return 'Hôm qua';
  return weekdayLabel(iso);
}

/** "Thứ Năm, 20/11/2026" */
export function longDate(iso: string): string {
  const d = parse(iso);
  return d ? `${WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` : '';
}

/** Thời điểm có múi giờ của máy, ví dụ "2026-11-20T08:30:00+07:00" (máy chủ cần ISO 8601 có múi giờ). */
export function isoWithOffset(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** "14/11" */
export function shortDate(iso: string): string {
  const d = parse(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` : '';
}

/** "14/11/2026" */
export function fullDate(iso: string): string {
  const d = parse(iso);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '';
}

/** "14:02 hôm nay", "14:02 · 12/11". */
export function when(iso: string, now: Date = new Date()): string {
  const d = parse(iso);
  if (!d) return '';
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay ? `${clock(iso)} hôm nay` : `${clock(iso)} · ${shortDate(iso)}`;
}

/** Chuẩn hoá giờ người dùng gõ: "7" → "07:00", "730" → "07:30", "7h30" → "07:30". Sai thì trả null. */
export function normalizeTime(input: string): string | null {
  const digits = input.trim().replace(/[hg:.\s]+/gi, ':').replace(/:$/, '');
  let h: number;
  let m: number;
  if (digits.includes(':')) {
    const [a, b] = digits.split(':');
    h = Number(a);
    m = b ? Number(b) : 0;
  } else if (/^\d{3,4}$/.test(digits)) {
    h = Number(digits.slice(0, -2));
    m = Number(digits.slice(-2));
  } else if (/^\d{1,2}$/.test(digits)) {
    h = Number(digits);
    m = 0;
  } else {
    return null;
  }
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${pad(h)}:${pad(m)}`;
}

/** Số phút từ 0 giờ của "HH:MM". */
export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** "0912345678" → "0912 345 678" cho dễ đọc. */
export function prettyPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : phone;
}

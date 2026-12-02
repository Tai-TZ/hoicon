import { vietnamNow } from '@/lib/vn-time';
import type { FamilySettings, Member } from '@/types/api';

// date.toordinal() của Python cho 1970-01-01: giữ cùng cách đếm tuần với máy chủ (src/services/duty.py).
const PY_ORDINAL_1970 = 719163;

/** Các con theo thứ tự trực, người trực tuần này đứng đầu (giống máy chủ). */
export function orderedChildren(settings: FamilySettings, members: Member[], now: number = Date.now()): Member[] {
  const rank = new Map(settings.duty_order.map((id, i) => [id, i]));
  const children = members
    .filter((m) => m.role === 'child')
    .sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size) || a.created_at.localeCompare(b.created_at));
  if (!settings.duty_rotate_weekly || children.length === 0) return children;
  const [y, m, d] = vietnamNow(now).day.split('-').map(Number);
  const days = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // thứ Hai = 0
  const week = Math.floor((days - weekday + PY_ORDINAL_1970) / 7);
  const shift = week % children.length;
  return [...children.slice(shift), ...children.slice(0, shift)];
}

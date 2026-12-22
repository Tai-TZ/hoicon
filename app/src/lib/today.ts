import { minutesOf } from '@/lib/format';
import { slotsOf } from '@/lib/medications';
import { vietnamNow } from '@/lib/vn-time';
import type { Appointment, Medication, ScamLesson } from '@/types/api';

// Lịch hẹn còn hiện tới 2 giờ sau giờ hẹn; báo trước từ một ngày.
const APPOINTMENT_GRACE_MS = 2 * 60 * 60 * 1000;
const APPOINTMENT_AHEAD_MS = 24 * 60 * 60 * 1000;

export type NextThing =
  | { place: 'appointments'; appointment: Appointment }
  | { place: 'medications'; time: string }
  | { place: 'lesson'; title: string };

/** Một việc đáng nhắc nhất trên màn hình chính: lịch hẹn sắp tới, giờ thuốc kế tiếp, rồi bài tuần này chưa xem. */
export function nextThing(
  now: number,
  {
    appointments,
    meds,
    lesson,
    lessonDone,
  }: {
    appointments: readonly Appointment[] | null;
    meds: readonly Medication[] | null;
    lesson: ScamLesson | null;
    lessonDone: string | null;
  },
): NextThing | null {
  const soon = (appointments ?? [])
    .filter((a) => {
      const starts = Date.parse(a.starts_at);
      return starts > now - APPOINTMENT_GRACE_MS && starts < now + APPOINTMENT_AHEAD_MS;
    })
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  if (soon) return { place: 'appointments', appointment: soon };

  const { minutes } = vietnamNow(now);
  const slot = slotsOf(meds ?? []).find((s) => minutesOf(s.time) >= minutes);
  if (slot) return { place: 'medications', time: slot.time };

  if (lesson && lessonDone !== lesson.week) return { place: 'lesson', title: lesson.scenario.title };
  return null;
}

/** Các mốc nhắc trước giờ hẹn người con chọn được (tối đa 3), tính bằng phút. */
export const REMINDER_OPTIONS = [10080, 1440, 120, 60, 0] as const;
export const DEFAULT_REMINDERS = [1440, 120];
export const MAX_REMINDERS = 3;

export function reminderLabel(minutes: number): string {
  if (minutes === 0) return 'Đúng giờ';
  if (minutes % 10080 === 0) return `${minutes / 10080} tuần trước`;
  if (minutes % 1440 === 0) return `${minutes / 1440} ngày trước`;
  if (minutes % 60 === 0) return `${minutes / 60} tiếng trước`;
  return `${minutes} phút trước`;
}

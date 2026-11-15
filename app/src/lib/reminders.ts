import { appointmentStore, syncAppointments } from '@/lib/family-info';
import type { Titles } from '@/lib/honorific';
import { medicationStore, syncMedications } from '@/lib/medications';
import { scheduleReminders } from '@/lib/notifications';

// Giờ hỏi thăm buổi sáng theo cài đặt gia đình (máy bố mẹ đặt khi tải cài đặt); null: tắt hỏi thăm.
let checkinTime: string | null = null;

export function configureCheckinReminder(time: string | null): void {
  checkinTime = time;
}

/**
 * Máy bố mẹ: tải lịch thuốc và lịch hẹn mới nhất (mất mạng thì dùng bản đã lưu) rồi đặt lại mọi lời nhắc
 * trên máy, kể cả lời nhắc hỏi thăm buổi sáng. Gọi khi mở app, khi quay lại app, khi vừa cho phép thông báo,
 * sau khi xác nhận đơn thuốc và khi cài đặt hỏi thăm đổi.
 */
export async function refreshReminders(t: Pick<Titles, 'parent'>): Promise<void> {
  await Promise.allSettled([syncMedications(), syncAppointments()]);
  try {
    await scheduleReminders(medicationStore.get() ?? [], appointmentStore.get() ?? [], t, checkinTime);
  } catch (e) {
    if (__DEV__) console.warn('[nhắc] Chưa đặt được lời nhắc', e);
  }
}

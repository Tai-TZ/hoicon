import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { setPushToken } from '@/lib/api';
import { clock, dayMonth } from '@/lib/format';
import { vietnamClockToDevice } from '@/lib/vn-time';
import type { Titles } from '@/lib/honorific';
import { medLine } from '@/lib/medications';
import type { Appointment, Medication, PushData } from '@/types/api';

/** Kênh Android cho cảnh báo Đỏ (máy chủ gửi vào kênh này), nhắc thuốc, nhắc lịch hẹn và tin nhắn thường. */
const ALERT_CHANNEL = 'alerts';
const MEDICATION_CHANNEL = 'medication';
const APPOINTMENT_CHANNEL = 'appointments';
const DEFAULT_CHANNEL = 'default';
const MEDICATION_PREFIX = 'med-';
const APPOINTMENT_PREFIX = 'appt-';
const CHECKIN_ID = 'checkin-daily';
/** Nút "Đã uống" trên lời nhắc thuốc. Tên nhóm không được có dấu ":" hay "-". */
const MEDICATION_CATEGORY = 'medication';
export const TAKEN_ACTION = 'taken';
/**
 * iOS chỉ giữ 64 lời nhắc đã hẹn cho mỗi app. Chia ngân sách: hỏi thăm buổi sáng 1, thuốc (lặp hằng ngày,
 * mỗi giờ uống một lời nhắc) tối đa 24; lịch hẹn dùng phần còn lại, gần nhất trước; chừa vài chỗ trống cho an toàn.
 */
const REMINDER_BUDGET = 60;
const MEDICATION_BUDGET = 24;

export type PermissionState = 'granted' | 'denied' | 'undetermined';

/** Đọc `data` của thông báo; dữ liệu lạ thì trả null. */
export function pushDataOf(raw: Record<string, unknown> | undefined): PushData | null {
  if (!raw) return null;
  const eventId = typeof raw.event_id === 'string' ? raw.event_id : null;
  switch (raw.type) {
    case 'alert':
    case 'escalation':
      return eventId ? { type: raw.type, event_id: eventId } : null;
    case 'reply':
      return { type: 'reply', reply_id: Number(raw.reply_id) || 0, event_id: eventId };
    case 'medication':
      return typeof raw.time === 'string' ? { type: 'medication', time: raw.time } : null;
    case 'dose':
      return typeof raw.day === 'string' && typeof raw.time === 'string' ? { type: 'dose', day: raw.day, time: raw.time } : null;
    case 'appointment':
      return typeof raw.id === 'string' ? { type: 'appointment', id: raw.id } : null;
    case 'blood_pressure':
      return typeof raw.member_id === 'string' ? { type: 'blood_pressure', member_id: raw.member_id } : null;
    case 'checkin': {
      const status = raw.status;
      const valid = status === 'good' || status === 'tired' || status === 'unwell' || status === 'missed';
      return valid && typeof raw.member_id === 'string' && typeof raw.day === 'string'
        ? { type: 'checkin', member_id: raw.member_id, status, day: raw.day }
        : null;
    }
    case 'digest':
      return typeof raw.day === 'string' ? { type: 'digest', day: raw.day } : null;
    case 'checkin_reminder':
      return { type: 'checkin_reminder' };
    case 'review':
      return { type: 'review', count: Number(raw.count) || 0 };
    case 'voice_proposal':
      return { type: 'voice_proposal' };
    case 'voice_answer':
      return { type: 'voice_answer', approved: raw.approved === true };
    case 'claim':
      return eventId ? { type: 'claim', event_id: eventId } : null;
    case 'content_report':
      return eventId ? { type: 'content_report', event_id: eventId } : null;
    case 'device':
      return typeof raw.member_id === 'string' ? { type: 'device', member_id: raw.member_id } : null;
    default:
      return null;
  }
}

let configured = false;

/** Gọi một lần khi mở app: cách hiện thông báo khi app đang mở, và các kênh Android. */
export function configureNotifications(): void {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      // Máy bố mẹ đang mở app: lời con nhắn hiện to bằng thẻ trong app, không cần thêm biểu ngữ.
      const quiet = pushDataOf(notification.request.content.data)?.type === 'reply';
      return { shouldShowBanner: !quiet, shouldShowList: !quiet, shouldPlaySound: !quiet, shouldSetBadge: false };
    },
  });
  // Lời nhắc thuốc có nút "Đã uống": bấm thì mở app và ghi ngay, không phải tìm màn hình thuốc.
  Notifications.setNotificationCategoryAsync(MEDICATION_CATEGORY, [
    { identifier: TAKEN_ACTION, buttonTitle: 'Đã uống', options: { opensAppToForeground: true } },
  ]).catch(() => undefined);
  if (Platform.OS !== 'android') return;
  // Trên Android 13 trở lên, phải có kênh trước thì máy mới hỏi quyền thông báo.
  const channels: [string, Notifications.NotificationChannelInput][] = [
    [
      ALERT_CHANNEL,
      {
        name: 'Cảnh báo nguy hiểm',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 400, 200, 400],
        lightColor: Colors.danger,
      },
    ],
    [MEDICATION_CHANNEL, { name: 'Nhắc uống thuốc', importance: AndroidImportance.HIGH }],
    [APPOINTMENT_CHANNEL, { name: 'Nhắc lịch hẹn', importance: AndroidImportance.HIGH }],
    [DEFAULT_CHANNEL, { name: 'Tin nhắn trong gia đình', importance: AndroidImportance.HIGH }],
  ];
  channels.forEach(([id, channel]) => {
    Notifications.setNotificationChannelAsync(id, channel).catch(() => undefined);
  });
}

export async function notificationPermission(): Promise<PermissionState> {
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted || permission.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return permission.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  const permission = await Notifications.requestPermissionsAsync();
  if (permission.granted || permission.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return permission.canAskAgain ? 'undetermined' : 'denied';
}

function projectId(): string | null {
  const fromExtra: unknown = Constants.expoConfig?.extra?.eas?.projectId;
  const id = typeof fromExtra === 'string' ? fromExtra : Constants.easConfig?.projectId;
  return id || null;
}

// Mã đã gửi lên máy chủ trong lần mở app này; trùng thì không gửi lại.
let sentPushToken: string | null = null;

export function hasRegisteredPushToken(): boolean {
  return sentPushToken !== null;
}

/**
 * Gửi mã nhận thông báo đẩy (Expo push token) của máy này lên máy chủ.
 * Chưa có quyền, chưa cấu hình EAS projectId, hoặc máy không lấy được mã thì bỏ qua lặng lẽ:
 * app vẫn tự hỏi máy chủ định kỳ khi đang mở.
 */
export async function registerPushToken(): Promise<void> {
  try {
    if ((await notificationPermission()) !== 'granted') return;
    const id = projectId();
    if (!id) {
      if (__DEV__) console.log('[push] Chưa có EAS projectId trong app.json: chưa đăng ký thông báo đẩy.');
      return;
    }
    const token = await Notifications.getExpoPushTokenAsync({ projectId: id });
    if (token.data === sentPushToken) return;
    await setPushToken(token.data);
    sentPushToken = token.data;
  } catch (e) {
    if (__DEV__) console.warn('[push] Chưa đăng ký được thông báo đẩy', e);
  }
}

/** "Còn 2 tiếng", "Ngày mai"… cho tiêu đề lời nhắc lịch hẹn. */
function leadLabel(minutes: number): string {
  if (minutes <= 0) return 'Đến giờ hẹn rồi';
  if (minutes < 60) return `Còn ${minutes} phút nữa`;
  if (minutes < 1440) return `Còn ${Math.round(minutes / 60)} tiếng nữa`;
  if (minutes < 2880) return 'Ngày mai có hẹn';
  return `Còn ${Math.round(minutes / 1440)} ngày nữa`;
}

/** "Nhắc mẹ: Khám tim lúc 08:30 ngày 20/11, ở BV Bạch Mai". */
export function appointmentText(appointment: Appointment, t: Pick<Titles, 'parent'>): string {
  const place = appointment.place.trim() ? `, ở ${appointment.place.trim()}` : '';
  return `Nhắc ${t.parent}: ${appointment.title} lúc ${clock(appointment.starts_at)} ngày ${dayMonth(appointment.starts_at)}${place}`;
}

/**
 * Đặt lời nhắc ngay trên máy (không cần máy chủ hay tài khoản Apple trả phí): uống thuốc hằng ngày,
 * mỗi giờ uống một lời nhắc liệt kê các thuốc của giờ đó; lịch hẹn theo từng mốc nhắc trước.
 * Xoá hết lời nhắc cũ của app rồi đặt lại, trong giới hạn 64 lời nhắc của iOS.
 */
export async function scheduleReminders(
  meds: readonly Medication[],
  appointments: readonly Appointment[],
  t: Pick<Titles, 'parent'>,
  /** Giờ hỏi thăm buổi sáng (giờ Việt Nam); null khi gia đình tắt hỏi thăm. */
  checkinTime: string | null = null,
): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(
        (n) => n.identifier.startsWith(MEDICATION_PREFIX) || n.identifier.startsWith(APPOINTMENT_PREFIX) || n.identifier === CHECKIN_ID,
      )
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if ((await notificationPermission()) !== 'granted') return;

  if (checkinTime && /^\d{2}:\d{2}$/.test(checkinTime)) {
    const { hour, minute } = vietnamClockToDevice(checkinTime);
    await Notifications.scheduleNotificationAsync({
      identifier: CHECKIN_ID,
      content: {
        title: `Hôm nay ${t.parent} thấy thế nào?`,
        body: 'Bấm vào đây để trả lời nhé.',
        data: { type: 'checkin_reminder' },
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: MEDICATION_CHANNEL },
    });
  }
  const checkinSlots = checkinTime ? 1 : 0;

  const byTime = new Map<string, Medication[]>();
  for (const med of meds) {
    for (const time of med.times) {
      if (!/^\d{2}:\d{2}$/.test(time)) continue;
      byTime.set(time, [...(byTime.get(time) ?? []), med]);
    }
  }
  const times = [...byTime.keys()].sort().slice(0, MEDICATION_BUDGET);
  for (const time of times) {
    const [hour, minute] = time.split(':').map(Number);
    const list = byTime.get(time) ?? [];
    await Notifications.scheduleNotificationAsync({
      identifier: `${MEDICATION_PREFIX}${time.replace(':', '')}`,
      content: {
        title: `Đến giờ uống thuốc rồi ${t.parent} ơi`,
        body: list.map(medLine).join(', '),
        data: { type: 'medication', time },
        categoryIdentifier: MEDICATION_CATEGORY,
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: MEDICATION_CHANNEL },
    });
  }

  // Mỗi lịch hẹn có tối đa 3 mốc nhắc; bỏ mốc đã qua, lấy các mốc gần nhất trong phần ngân sách còn lại.
  const now = Date.now();
  const due = appointments
    .flatMap((appointment) =>
      appointment.reminders.map((minutes) => ({ appointment, minutes, at: Date.parse(appointment.starts_at) - minutes * 60_000 })),
    )
    .filter((r) => Number.isFinite(r.at) && r.at > now + 30_000)
    .sort((a, b) => a.at - b.at)
    .slice(0, REMINDER_BUDGET - checkinSlots - times.length);
  for (const { appointment, minutes, at } of due) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${APPOINTMENT_PREFIX}${appointment.id}-${minutes}`,
      content: {
        title: leadLabel(minutes),
        body: appointmentText(appointment, t),
        data: { type: 'appointment', id: appointment.id },
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: APPOINTMENT_CHANNEL },
    });
  }
}

/** Khi rời gia đình: huỷ mọi lời nhắc đã hẹn và xoá thông báo đang hiện. */
export async function clearLocalNotifications(): Promise<void> {
  sentPushToken = null;
  await Promise.allSettled([
    Notifications.cancelAllScheduledNotificationsAsync(),
    Notifications.dismissAllNotificationsAsync(),
  ]);
}

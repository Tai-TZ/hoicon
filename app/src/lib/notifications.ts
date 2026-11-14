import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { setPushToken } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import type { Medication, PushData } from '@/types/api';

/** Kênh Android cho cảnh báo Đỏ (máy chủ gửi vào kênh này), nhắc thuốc và tin nhắn thường. */
const ALERT_CHANNEL = 'alerts';
const MEDICATION_CHANNEL = 'medication';
const DEFAULT_CHANNEL = 'default';
const MEDICATION_PREFIX = 'med-';
// iOS chỉ giữ tối đa 64 lời nhắc đã hẹn.
const MAX_REMINDERS = 48;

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

/**
 * Đặt lời nhắc uống thuốc hằng ngày ngay trên máy (không cần máy chủ hay tài khoản Apple trả phí).
 * Mỗi giờ uống là một lời nhắc liệt kê các thuốc của giờ đó. Xoá hết lời nhắc cũ rồi đặt lại.
 */
export async function scheduleMedicationReminders(meds: readonly Medication[], t: Pick<Titles, 'parent'>): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(MEDICATION_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if ((await notificationPermission()) !== 'granted') return;

  const byTime = new Map<string, Medication[]>();
  for (const med of meds) {
    for (const time of med.times) {
      if (!/^\d{2}:\d{2}$/.test(time)) continue;
      byTime.set(time, [...(byTime.get(time) ?? []), med]);
    }
  }
  const times = [...byTime.keys()].sort().slice(0, MAX_REMINDERS);
  for (const time of times) {
    const [hour, minute] = time.split(':').map(Number);
    const list = byTime.get(time) ?? [];
    await Notifications.scheduleNotificationAsync({
      identifier: `${MEDICATION_PREFIX}${time.replace(':', '')}`,
      content: {
        title: `Đến giờ uống thuốc rồi ${t.parent} ơi`,
        body: list.map((m) => [m.drug, m.dose].filter(Boolean).join(' ')).join(', '),
        data: { type: 'medication', time },
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: MEDICATION_CHANNEL },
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

import AsyncStorage from '@react-native-async-storage/async-storage';

import { listCheckins } from '@/lib/api';
import { StorageKeys } from '@/lib/storage-keys';
import { createStore } from '@/lib/store';
import type { Checkin, CheckinStatus } from '@/types/api';

/** Hỏi thăm 14 ngày gần nhất của cả gia đình (máy con), mới nhất trước. null: chưa tải. */
export const checkinStore = createStore<Checkin[] | null>(null);

export const CHECKIN_DAYS = 14;

export const CHECKIN_LABEL: Record<CheckinStatus, string> = {
  good: 'Khoẻ',
  tired: 'Hơi mệt',
  unwell: 'Không khoẻ',
  missed: 'Chưa trả lời',
};

export async function syncCheckins(): Promise<Checkin[]> {
  const list = await listCheckins(CHECKIN_DAYS);
  checkinStore.set(list);
  return list;
}

export function clearCheckins(): void {
  askedDay = null;
  checkinStore.set(null);
}

/** Câu trả lời hôm nay của một người (bỏ qua dòng "missed": vẫn được trả lời muộn). */
export function answeredToday(list: readonly Checkin[], memberId: string, today: string): Checkin | undefined {
  return list.find((c) => c.member_id === memberId && c.day === today && c.status !== 'missed');
}

// Giữ cả trong bộ nhớ: mở app và quay lại app gần như cùng lúc thì không hiện hai lần.
let askedDay: string | null = null;

/** Máy bố mẹ đã hiện màn hình hỏi thăm hôm nay chưa (trả lời hay bấm "Để sau" đều tính). */
export async function askedOn(day: string): Promise<boolean> {
  if (askedDay === day) return true;
  return (await AsyncStorage.getItem(StorageKeys.checkinAskedDay).catch(() => null)) === day;
}

export function markAsked(day: string): void {
  askedDay = day;
  AsyncStorage.setItem(StorageKeys.checkinAskedDay, day).catch(() => undefined);
}

import AsyncStorage from '@react-native-async-storage/async-storage';

import { StorageKeys } from '@/lib/storage-keys';
import { createStore } from '@/lib/store';

/**
 * Câu người con đã trả lời cho từng cảnh báo (event_id → câu), lưu trên máy con
 * để mở lại app vẫn biết cảnh báo nào đã trả lời. Chỉ giữ các cảnh báo gần đây.
 */
export const sentReplyStore = createStore<Record<string, string>>({});
const KEEP = 100;

let loaded = false;

export function loadSentReplies(): void {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(StorageKeys.sentReplies)
    .then((raw) => {
      if (raw) sentReplyStore.set({ ...(JSON.parse(raw) as Record<string, string>), ...sentReplyStore.get() });
    })
    .catch(() => undefined);
}

export function rememberSentReply(eventId: string, text: string): void {
  const entries = Object.entries({ ...sentReplyStore.get(), [eventId]: text });
  const next = Object.fromEntries(entries.slice(-KEEP));
  sentReplyStore.set(next);
  AsyncStorage.setItem(StorageKeys.sentReplies, JSON.stringify(next)).catch(() => undefined);
}

export function forgetSentReply(eventId: string): void {
  const next = { ...sentReplyStore.get() };
  delete next[eventId];
  sentReplyStore.set(next);
}

export function clearSentReplies(): void {
  loaded = false;
  sentReplyStore.set({});
}

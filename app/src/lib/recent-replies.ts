import AsyncStorage from '@react-native-async-storage/async-storage';

import { childLabel, type Titles } from '@/lib/honorific';
import { StorageKeys } from '@/lib/storage-keys';
import { createStore, type ReadableStore } from '@/lib/store';
import type { Reply } from '@/types/api';

// Sau từng này thời gian thì thôi hiện, để bố mẹ không nhầm là con vừa nhắn.
const SHOW_FOR_MS = 6 * 60 * 60 * 1000;
const KEEP = 5;

/**
 * Các lời con nhắn gần đây, mới nhất đứng đầu. Lưu trên máy để bố mẹ xem lại ở màn hình chính
 * kể cả khi đã đóng thẻ trả lời hoặc tắt hẳn app rồi mở lại.
 */
const recent = createStore<readonly Reply[]>([]);
export const recentReplyStore: ReadableStore<readonly Reply[]> = recent;

/** Các lời nhắn đang mở thành thẻ nổi, xem lần lượt từng lời: con nhắn hai tin liền nhau thì không mất tin nào. */
const opened = createStore<readonly Reply[]>([]);
export const openedReplyStore: ReadableStore<readonly Reply[]> = opened;

let loading: Promise<void> | null = null;

export function spokenReply(reply: Reply, t: Pick<Titles, 'Child' | 'children'>): string {
  const who = childLabel(t, reply.from_name);
  return reply.text ? `${who} vừa trả lời: ${reply.text}` : `${who} vừa gửi lời nhắn thoại`;
}

/** Chỉ các lời còn mới (trong 6 giờ). */
export function stillRecent(replies: readonly Reply[], now: number): Reply[] {
  return replies.filter((reply) => now - Date.parse(reply.at) < SHOW_FOR_MS);
}

function merge(added: readonly Reply[]): void {
  const known = new Set(recent.get().map((reply) => reply.id));
  const fresh = added.filter((reply) => !known.has(reply.id));
  if (fresh.length) recent.set([...recent.get(), ...fresh].sort((a, b) => b.id - a.id).slice(0, KEEP));
}

/** Đọc các lời đã lưu từ lần mở app trước. */
export function loadRecentReplies(): Promise<void> {
  loading ??= AsyncStorage.getItem(StorageKeys.recentReplies)
    .then((raw) => {
      if (raw) merge(JSON.parse(raw) as Reply[]);
    })
    .catch(() => undefined);
  return loading;
}

export async function saveReplies(replies: readonly Reply[]): Promise<void> {
  merge(replies);
  // Đọc xong các lời đã lưu rồi mới ghi, không thì ghi đè mất chúng.
  await loadRecentReplies();
  await AsyncStorage.setItem(StorageKeys.recentReplies, JSON.stringify(recent.get())).catch(() => undefined);
}

/** Mở thẻ xem các lời nhắn theo thứ tự đưa vào; đang có thẻ mở thì xếp vào sau. */
export function openReplies(replies: readonly Reply[]): void {
  const waiting = new Set(opened.get().map((reply) => reply.id));
  opened.set([...opened.get(), ...replies.filter((reply) => !waiting.has(reply.id))]);
}

/** Đóng thẻ đang xem; còn lời khác thì hiện lời kế tiếp. */
export function closeReply(): void {
  opened.set(opened.get().slice(1));
}

export function clearReplies(): void {
  loading = null;
  recent.set([]);
  opened.set([]);
}

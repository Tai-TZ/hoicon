import AsyncStorage from '@react-native-async-storage/async-storage';

import { childLabel, type Titles } from '@/lib/honorific';
import { StorageKeys } from '@/lib/storage-keys';
import { createStore, type ReadableStore } from '@/lib/store';
import type { Reply } from '@/types/api';

/**
 * Câu con nhắn gần nhất, lưu trên máy để bố mẹ xem lại ở màn hình chính
 * kể cả khi đã đóng thẻ trả lời hoặc tắt hẳn app rồi mở lại.
 */
const store = createStore<Reply | null>(null);
// Sau từng này thời gian thì thôi hiện, để bố mẹ không nhầm là con vừa nhắn.
const SHOW_FOR_MS = 6 * 60 * 60 * 1000;

let loaded = false;

export function spokenReply(reply: Reply, t: Pick<Titles, 'Child' | 'children'>): string {
  const who = childLabel(t, reply.from_name);
  return reply.text ? `${who} vừa trả lời: ${reply.text}` : `${who} vừa gửi lời nhắn thoại`;
}

export function saveLastReply(reply: Reply): void {
  store.set(reply);
  AsyncStorage.setItem(StorageKeys.lastReply, JSON.stringify(reply)).catch(() => undefined);
}

export function clearLastReply(): void {
  loaded = false;
  store.set(null);
}

function loadOnce(): void {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(StorageKeys.lastReply)
    .then((raw) => {
      if (raw && !store.get()) store.set(JSON.parse(raw) as Reply);
    })
    .catch(() => undefined);
}

/** Đăng ký theo dõi; chỉ trả câu còn mới (trong 6 giờ). */
export const lastReplyStore: ReadableStore<Reply | null> = {
  subscribe(listener: () => void) {
    loadOnce();
    return store.subscribe(listener);
  },
  get(): Reply | null {
    const reply = store.get();
    return reply && Date.now() - Date.parse(reply.at) < SHOW_FOR_MS ? reply : null;
  },
};

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { listReplies } from '@/lib/api';
import { onCheckReplies } from '@/lib/reply-feed';
import { StorageKeys } from '@/lib/storage-keys';
import type { Reply } from '@/types/api';

const POLL_MS = 5000;
const PAGE = 50;
// Câu trả lời cũ hơn mức này không đọc to nữa: bố mẹ sẽ tưởng con vừa nói.
const FRESH_MS = 10 * 60 * 1000;

async function readCursor(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(StorageKeys.replyCursor);
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Máy vừa ghép: bỏ qua mọi câu cũ, chỉ lấy mốc mới nhất để từ giờ nhận câu mới. */
async function latestId(): Promise<number> {
  let after = 0;
  for (let page = 0; page < 20; page++) {
    const replies = await listReplies(after, PAGE);
    if (!replies.length) break;
    after = replies[replies.length - 1].id;
    if (replies.length < PAGE) break;
  }
  return after;
}

/**
 * Máy bố mẹ: hỏi máy chủ vài giây một lần (từ mốc đã lưu, không tải lại từ đầu) khi app đang mở,
 * và hỏi ngay khi có thông báo "con vừa trả lời". Gọi `onReplies` với mọi câu mới, và riêng các câu
 * tới trong 10 phút (`fresh`) để đọc to.
 */
export function useIncomingReplies(onReplies: (replies: Reply[], fresh: Reply[]) => void): void {
  const handler = useRef(onReplies);
  useEffect(() => {
    handler.current = onReplies;
  });

  useEffect(() => {
    let cancelled = false;
    let busy = false;
    let cursor: number | null = null;

    async function tick() {
      if (busy || cancelled || AppState.currentState === 'background') return;
      busy = true;
      try {
        if (cursor === null) {
          const stored = await readCursor();
          cursor = stored ?? (await latestId());
          if (stored === null) await AsyncStorage.setItem(StorageKeys.replyCursor, String(cursor));
        }
        const replies = await listReplies(cursor, PAGE);
        if (cancelled || !replies.length) return;
        cursor = replies[replies.length - 1].id;
        await AsyncStorage.setItem(StorageKeys.replyCursor, String(cursor));
        const fresh = replies.filter((r) => Date.now() - Date.parse(r.at) < FRESH_MS);
        handler.current(replies, fresh);
      } catch {
        // Mất mạng tạm thời: lần hỏi sau thử lại.
      } finally {
        busy = false;
      }
    }

    tick();
    const timer = setInterval(tick, POLL_MS);
    const stopListening = onCheckReplies(tick);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      stopListening();
      subscription.remove();
    };
  }, []);
}

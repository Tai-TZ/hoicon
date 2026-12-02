import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getEvent } from '@/lib/api';
import type { AskEvent } from '@/types/api';

const POLL_MS = 5000;

/**
 * Theo dõi thang chuyển tiếp của một kết quả Đỏ hoặc cần con xem: hỏi máy chủ vài giây một lần
 * cho tới khi con đã trả lời (máy chủ cũ chưa có thang: tới khi con đã mở xem). Kết quả khác không cần theo dõi.
 */
export function useLiveEvent(initial: AskEvent): AskEvent {
  const [event, setEvent] = useState(initial);
  const needsChild = event.risk === 'red' || event.needs_review;
  const done = event.progress ? !!event.progress.replied_at : event.alert_status === 'seen';
  const watching = needsChild && event.alert_status !== 'none' && !done;

  useEffect(() => {
    if (!watching) return;
    let cancelled = false;
    const timer = setInterval(() => {
      if (AppState.currentState === 'background') return;
      getEvent(event.id)
        .then((next) => {
          if (!cancelled) setEvent(next);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [watching, event.id]);

  return event;
}

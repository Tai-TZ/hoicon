import { useState } from 'react';

import { useStore } from '@/hooks/use-store';
import { errorMessage, markSeen, sendReply } from '@/lib/api';
import { forgetSentReply, rememberSentReply, sentReplyStore } from '@/lib/sent-replies';
import type { AskEvent } from '@/types/api';

/**
 * Người con trả lời một cảnh báo. Hiện "đã gửi" ngay, gửi lỗi thì gỡ ra và báo lỗi.
 * Trả lời nghĩa là đã xem, nên cũng báo "đã xem" cho máy bố mẹ.
 */
export function useReplySender(): {
  sent: Record<string, string>;
  sending: string | null;
  error: string | null;
  send: (event: Pick<AskEvent, 'id' | 'seen_at'>, text: string) => Promise<boolean>;
} {
  const sent = useStore(sentReplyStore);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (event: Pick<AskEvent, 'id' | 'seen_at'>, text: string) => {
    setError(null);
    setSending(event.id);
    rememberSentReply(event.id, text);
    if (!event.seen_at) markSeen(event.id).catch(() => undefined);
    try {
      await sendReply(text, event.id);
      return true;
    } catch (e) {
      forgetSentReply(event.id);
      setError(errorMessage(e, 'Chưa gửi được, thử lại nhé.'));
      return false;
    } finally {
      setSending(null);
    }
  };

  return { sent, sending, error, send };
}

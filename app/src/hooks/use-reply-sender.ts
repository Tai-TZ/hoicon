import { useState } from 'react';

import { useStore } from '@/hooks/use-store';
import { errorMessage, markSeen, sendReply } from '@/lib/api';
import { discardRecording, recordingBase64, RecordingTooLargeError } from '@/lib/recording';
import { forgetSentReply, rememberSentReply, sentReplyStore } from '@/lib/sent-replies';
import type { AskEvent } from '@/types/api';

export interface OutgoingReply {
  text?: string;
  /** Lời nhắn thoại vừa ghi trên máy. */
  audioUri?: string | null;
  /** Lưu thành lời dặn để lần sau Hỏi Con tự trả lời câu này. */
  saveAsNote?: boolean;
}

/** Câu hiện ở thẻ "Đã gửi" trên máy con. */
function sentLabel(reply: OutgoingReply): string {
  if (!reply.audioUri) return reply.text ?? '';
  return reply.text ? `${reply.text} (kèm lời nhắn thoại)` : 'Lời nhắn thoại';
}

/**
 * Người con trả lời một cảnh báo bằng chữ, giọng thật hoặc cả hai. Hiện "đã gửi" ngay, gửi lỗi thì gỡ ra
 * và báo lỗi. Trả lời nghĩa là đã xem, nên cũng báo "đã xem" cho máy bố mẹ.
 */
export function useReplySender(): {
  sent: Record<string, string>;
  sending: string | null;
  error: string | null;
  send: (event: Pick<AskEvent, 'id' | 'seen_at'>, reply: OutgoingReply) => Promise<boolean>;
} {
  const sent = useStore(sentReplyStore);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (event: Pick<AskEvent, 'id' | 'seen_at'>, reply: OutgoingReply) => {
    setError(null);
    setSending(event.id);
    rememberSentReply(event.id, sentLabel(reply));
    if (!event.seen_at) markSeen(event.id).catch(() => undefined);
    try {
      const audioBase64 = reply.audioUri ? await recordingBase64(reply.audioUri) : undefined;
      await sendReply({ eventId: event.id, text: reply.text, audioBase64, saveAsNote: reply.saveAsNote });
      discardRecording(reply.audioUri ?? null);
      return true;
    } catch (e) {
      forgetSentReply(event.id);
      setError(e instanceof RecordingTooLargeError ? e.message : errorMessage(e, 'Chưa gửi được, thử lại nhé.'));
      return false;
    } finally {
      setSending(null);
    }
  };

  return { sent, sending, error, send };
}

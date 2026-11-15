import { authedSource, request } from '@/lib/api/client';
import type { Reply } from '@/types/api';

// Lời nhắn thoại (tới 3 MB) có thể lâu khi mạng yếu.
const UPLOAD_TIMEOUT_MS = 60_000;

export interface ReplyInput {
  eventId: string | null;
  text?: string;
  /** Lời nhắn thoại bằng giọng thật của con (m4a). */
  audioBase64?: string;
  /** Lưu thành lời dặn: lần sau bố mẹ hỏi câu này, Hỏi Con tự trả lời. Cần câu hỏi có chữ và câu trả lời có chữ. */
  saveAsNote?: boolean;
}

/** Người con trả lời; máy chủ đẩy thông báo tới mọi máy của bố mẹ. */
export function sendReply(input: ReplyInput): Promise<Reply> {
  return request<Reply>('/replies', {
    method: 'POST',
    timeoutMs: input.audioBase64 ? UPLOAD_TIMEOUT_MS : undefined,
    body: {
      event_id: input.eventId,
      text: input.text || undefined,
      audio_base64: input.audioBase64,
      save_as_note: input.saveAsNote || undefined,
    },
  });
}

/** Các câu trả lời có id lớn hơn `after`, xếp tăng dần theo id. */
export async function listReplies(after: number, limit = 50): Promise<Reply[]> {
  const data = await request<{ replies: Reply[] }>('/replies', { query: { after, limit } });
  return data.replies;
}

/** Lời nhắn thoại của con, tải kèm khoá đăng nhập. */
export function replyAudioSource(reply: Pick<Reply, 'id' | 'audio_url'>): { uri: string; headers: Record<string, string> } {
  return authedSource(reply.audio_url ?? `replies/${reply.id}/audio`);
}

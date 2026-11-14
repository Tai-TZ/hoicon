import { request } from '@/lib/api/client';
import type { Reply } from '@/types/api';

/** Người con trả lời; máy chủ đẩy thông báo tới mọi máy của bố mẹ. */
export function sendReply(text: string, eventId: string | null): Promise<Reply> {
  return request<Reply>('/replies', { method: 'POST', body: { event_id: eventId, text } });
}

/** Các câu trả lời có id lớn hơn `after`, xếp tăng dần theo id. */
export async function listReplies(after: number, limit = 50): Promise<Reply[]> {
  const data = await request<{ replies: Reply[] }>('/replies', { query: { after, limit } });
  return data.replies;
}

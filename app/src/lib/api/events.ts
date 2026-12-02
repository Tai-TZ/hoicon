import type { ImageSource } from 'expo-image';

import { ApiError, authedSource, request } from '@/lib/api/client';
import { readImageText } from '@/lib/ocr';
import { photoBase64 } from '@/lib/photo';
import type { AskEvent, ContentReportReason, EventKind, ReportResult, Risk } from '@/types/api';

// Đọc ảnh và trả lời có thể mất lâu khi model dự phòng phải chạy.
const ASK_TIMEOUT_MS = 90_000;

export interface AskInput {
  imageUri?: string;
  /** Chữ máy tự đọc được trong ảnh (OCR ngay trên máy), để bộ luật xét được ảnh mà không cần AI. */
  imageText?: string | null;
  text?: string;
  threadId?: string | null;
  /** Một mã cho mỗi câu hỏi, dùng lại khi bấm "Thử lại" để không báo con hai lần. */
  requestId: string;
}

/** Gửi ảnh hoặc chữ để được trả lời. `imageUri` là ảnh JPEG đã thu nhỏ (xem photo.ts); chữ trong ảnh đọc ngay trên máy (ocr.ts). */
export async function ask(input: AskInput): Promise<AskEvent> {
  const imageBase64 = input.imageUri ? photoBase64(input.imageUri) : undefined;
  if (input.imageUri && !imageBase64) {
    throw new ApiError('Chưa đọc được ảnh. Chụp lại giúp nhé.', 'invalid');
  }
  // Đọc chữ trong ảnh ngay trên máy (tối đa vài giây); không đọc được thì vẫn gửi ảnh như thường.
  const imageText = input.imageText ?? (input.imageUri ? await readImageText(input.imageUri) : null);
  return request<AskEvent>('/ask', {
    method: 'POST',
    timeoutMs: ASK_TIMEOUT_MS,
    body: {
      text: input.text || undefined,
      image_base64: imageBase64,
      image_text: imageBase64 && imageText ? imageText.slice(0, 4000) : undefined,
      thread_id: input.threadId ?? undefined,
      client_request_id: input.requestId,
    },
  });
}

export interface EventPage {
  events: AskEvent[];
  next_cursor: string | null;
}

export function listEvents(query: { limit?: number; cursor?: string | null; kind?: EventKind; risk?: Risk } = {}): Promise<EventPage> {
  return request<EventPage>('/events', { query: { limit: 30, ...query } });
}

export function getEvent(id: string): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}`);
}

/** Người con mở xem cảnh báo: máy bố mẹ sẽ hiện "Con đã xem". */
export function markSeen(id: string): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}/seen`, { method: 'POST' });
}

export function sendFeedback(id: string, verdict: 'correct' | 'wrong', note?: string): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}/feedback`, {
    method: 'POST',
    body: { verdict, note: note || undefined },
  });
}

/** "Câu trả lời có giúp không?": chỉ để đo Hỏi Con có ích không, không gửi thông báo cho ai. */
export function markHelpful(id: string, helpful: boolean): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}/helpful`, { method: 'POST', body: { helpful } });
}

/** "Tôi nhận việc này": các con khác được báo đã có người lo. 409 khi người khác đã nhận trước. */
export function claimEvent(id: string): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}/claim`, { method: 'POST' });
}

/** Trả lại việc đã nhận. */
export function releaseEvent(id: string): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}/claim`, { method: 'DELETE' });
}

/**
 * Báo câu trả lời sai hoặc không phù hợp (điều kiện của Google Play cho nội dung do AI tạo). Người vận hành
 * Hỏi Con đọc các câu bị báo để sửa; bố mẹ báo thì người con cũng được báo để xem lại cùng bố mẹ.
 */
export function reportContent(id: string, reason: ContentReportReason, note?: string): Promise<AskEvent> {
  return request<AskEvent>(`/events/${encodeURIComponent(id)}/content-report`, {
    method: 'POST',
    body: { reason, note: note || undefined },
  });
}

/** Chia sẻ chữ của tin lừa đảo (không bao giờ gửi ảnh) lên kho chung của cộng đồng. */
export function reportEvent(id: string, input: { text?: string; note?: string }): Promise<ReportResult> {
  return request<ReportResult>(`/events/${encodeURIComponent(id)}/report`, {
    method: 'POST',
    body: { text: input.text || undefined, note: input.note || undefined },
  });
}

/**
 * Nguồn ảnh cho expo-image, có khoá đăng nhập. Ảnh là dữ liệu riêng tư nên chỉ giữ trong bộ nhớ,
 * không lưu vào bộ nhớ đệm trên đĩa.
 */
export function eventImageSource(event: Pick<AskEvent, 'id' | 'image_url'>): ImageSource | null {
  if (!event.image_url) return null;
  return { ...authedSource(event.image_url), cacheKey: `event-${event.id}` };
}

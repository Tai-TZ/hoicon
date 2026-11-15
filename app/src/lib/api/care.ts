import { request } from '@/lib/api/client';
import type { Checkin, CheckinStatus, Digest } from '@/types/api';

/** Bố mẹ trả lời hỏi thăm hôm nay (trả lời lại trong ngày thì thay câu cũ). "Không khoẻ" báo con ngay. */
export function answerCheckin(status: Exclude<CheckinStatus, 'missed'>): Promise<Checkin> {
  return request<Checkin>('/checkins', { method: 'POST', body: { status } });
}

/** Hỏi thăm `days` ngày gần nhất (1..90), ngày mới nhất trước. */
export async function listCheckins(days = 14): Promise<Checkin[]> {
  const data = await request<{ checkins: Checkin[] }>('/checkins', { query: { days } });
  return data.checkins;
}

/** Bản tin một ngày cho người con (`day` YYYY-MM-DD giờ Việt Nam; bỏ trống là hôm nay). */
export function getDigest(day?: string): Promise<Digest> {
  return request<Digest>('/digest', { query: { day } });
}

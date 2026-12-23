import { request } from '@/lib/api/client';
import type { BloodPressureEntry, BloodPressureReading } from '@/types/api';

/** Ghi một lần đo của chính bố mẹ trên máy này, đo cách đây `secondsAgo` giây. Gửi lại cùng `requestId` không ghi trùng. */
export function addBloodPressure(reading: BloodPressureReading, requestId: string, secondsAgo: number): Promise<BloodPressureEntry> {
  return request<BloodPressureEntry>('/blood-pressure', {
    method: 'POST',
    body: { reading, client_request_id: requestId, seconds_ago: secondsAgo },
  });
}

/** Các lần đo `days` ngày gần nhất, mới nhất trước. */
export async function listBloodPressures(days: number): Promise<BloodPressureEntry[]> {
  const data = await request<{ entries: BloodPressureEntry[] }>('/blood-pressure', { query: { days } });
  return data.entries;
}

/** Bố mẹ bấm "Có dấu hiệu" sau lần đo rất cao: báo khẩn các con. */
export function reportBloodPressureSymptoms(id: string): Promise<BloodPressureEntry> {
  return request<BloodPressureEntry>(`/blood-pressure/${encodeURIComponent(id)}/symptoms`, { method: 'POST' });
}

export function deleteBloodPressure(id: string): Promise<void> {
  return request<void>(`/blood-pressure/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

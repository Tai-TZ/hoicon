import { request } from '@/lib/api/client';
import type { ScamCheck, ScamLesson, ScamPatterns } from '@/types/api';

/** Dấu hiệu và kịch bản lừa đảo hay gặp (màn hình tìm hiểu). */
export function getScamPatterns(): Promise<ScamPatterns> {
  return request<ScamPatterns>('/scams/patterns');
}

/** Chiêu lừa tuần này (đổi mỗi thứ Hai). */
export function getScamLesson(): Promise<ScamLesson> {
  return request<ScamLesson>('/scams/lesson');
}

/** Tra một số điện thoại, đường link hoặc số tài khoản trong kho báo cáo của cộng đồng. */
export function checkScam(value: string): Promise<ScamCheck> {
  return request<ScamCheck>('/scams/check', { query: { value } });
}

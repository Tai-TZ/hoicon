import { ApiError, hasAuthToken, request, resolveUrl } from '@/lib/api/client';

const MAX_CHARS = 1500;

/**
 * Nhờ backend tạo giọng đọc tự nhiên cho một câu; trả địa chỉ file âm thanh để phát.
 * Lỗi, quá `timeoutMs`, chưa đăng nhập hoặc máy chủ tắt giọng tự nhiên (503) thì ném lỗi
 * để nơi gọi quay về giọng có sẵn của máy.
 */
export async function requestSpeech(text: string, timeoutMs: number): Promise<string> {
  if (!hasAuthToken()) throw new ApiError('Chưa đăng nhập', 'unauthorized');
  const data = await request<{ id: string }>('/tts', {
    method: 'POST',
    body: { text: text.slice(0, MAX_CHARS) },
    timeoutMs,
  });
  return resolveUrl(`tts/${encodeURIComponent(data.id)}.wav`);
}

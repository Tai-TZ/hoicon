import { ApiError, hasAuthToken, request, resolveUrl } from '@/lib/api/client';
import type { Family, SpeechResult, SpeechSource, VoiceProfile, VoiceScript, VoicesInfo } from '@/types/api';

const MAX_CHARS = 1500;
// Mẫu giọng tới 10 MB.
const SAMPLE_TIMEOUT_MS = 120_000;

export type SpeechRequest =
  /**
   * Chữ tuỳ ý: đọc bằng giọng tự nhiên gia đình đã chọn, không bao giờ bằng giọng con.
   * `natural_voice`: nghe thử một giọng dựng sẵn trước khi chọn.
   */
  | { text: string; natural_voice?: string }
  /** Lời nhắn, lời dặn hoặc câu trả lời đã lưu: máy chủ tự lấy chữ và chọn giọng con nếu được phép. */
  | { source: SpeechSource; voice: 'child' };

/**
 * Nhờ backend tạo giọng đọc; trả địa chỉ âm thanh (không cần khoá) và giọng thực sự đã dùng.
 * Lỗi, quá `timeoutMs`, chưa đăng nhập hoặc máy chủ chưa bật giọng (503) thì ném lỗi
 * để nơi gọi quay về giọng có sẵn của máy.
 */
export async function requestSpeech(input: SpeechRequest, timeoutMs: number): Promise<SpeechResult & { audioUrl: string }> {
  if (!hasAuthToken()) throw new ApiError('Chưa đăng nhập', 'unauthorized');
  const body = 'text' in input ? { ...input, text: input.text.slice(0, MAX_CHARS) } : input;
  const result = await request<SpeechResult>('/tts', { method: 'POST', body, timeoutMs });
  return { ...result, audioUrl: resolveUrl(result.url) };
}

/** Các giọng máy chủ hỗ trợ: giọng tự nhiên dựng sẵn và giọng do máy tạo của từng người con. */
export function getVoices(): Promise<VoicesInfo> {
  return request<VoicesInfo>('/voices');
}

/**
 * Một câu cố định đọc bằng giọng do máy tạo của chính người con, để nghe thử độ giống trước khi bật.
 * 409: giọng chưa sẵn sàng; 503: máy chủ không có dịch vụ tạo giọng.
 */
export async function previewMyVoice(timeoutMs = 20_000): Promise<string> {
  const data = await request<{ id: string; url: string }>('/voice/preview', { method: 'POST', timeoutMs });
  return resolveUrl(data.url);
}

/** Giọng của người con đang dùng máy (đã tạo chưa, máy chủ có hỗ trợ không). */
export function getVoiceProfile(): Promise<VoiceProfile> {
  return request<VoiceProfile>('/voice/profile');
}

/** Câu đồng ý và đoạn văn để đọc trong một lần ghi. */
export function getVoiceScript(): Promise<VoiceScript> {
  return request<VoiceScript>('/voice/script');
}

/** Gửi mẫu giọng để tạo giọng; máy chủ trả trạng thái 'pending', hỏi lại tới khi 'ready' hoặc 'failed'. */
export function uploadVoiceSample(sampleBase64: string): Promise<VoiceProfile> {
  return request<VoiceProfile>('/voice/profile', {
    method: 'POST',
    body: { sample_base64: sampleBase64, consent: true },
    timeoutMs: SAMPLE_TIMEOUT_MS,
  });
}

/** Xoá mẫu giọng và giọng đã tạo ở nhà cung cấp. */
export function deleteVoiceProfile(): Promise<void> {
  return request<void>('/voice/profile', { method: 'DELETE' });
}

/** Bố mẹ nghe thử giọng con đề xuất (một câu cố định), trước khi đồng ý. 409: không có đề xuất hay giọng chưa sẵn sàng. */
export async function previewVoiceProposal(timeoutMs = 20_000): Promise<string> {
  const data = await request<{ id: string; url: string }>('/family/voice-proposal/preview', { method: 'POST', timeoutMs });
  return resolveUrl(data.url);
}

/** Bố mẹ đồng ý giọng mới, hay giữ giọng cũ. Người con đã đề xuất được báo lại. */
export function answerVoiceProposal(approve: boolean): Promise<Family> {
  return request<Family>(`/family/voice-proposal/${approve ? 'approve' : 'decline'}`, { method: 'POST' });
}

/** Người con rút lại đề xuất đổi giọng. */
export function withdrawVoiceProposal(): Promise<Family> {
  return request<Family>('/family/voice-proposal', { method: 'DELETE' });
}

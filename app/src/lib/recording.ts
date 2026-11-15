import { RecordingPresets, type RecordingOptions } from 'expo-audio';
import { File } from 'expo-file-system';

/** Lời nhắn, lời dặn: một kênh, 64 kbps — 90 giây khoảng 0,7 MB (máy chủ nhận tới 3 MB). */
export const MESSAGE_RECORDING: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000 };
/** Mẫu giọng để tạo giọng: chất lượng cao hơn (máy chủ nhận tới 10 MB). */
export const SAMPLE_RECORDING: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1 };

export const MESSAGE_MAX_SECONDS = 90;
const MESSAGE_MAX_BYTES = 3 * 1024 * 1024;
export const SAMPLE_MAX_BYTES = 10 * 1024 * 1024;

export class RecordingTooLargeError extends Error {
  constructor() {
    super('Bản ghi dài quá. Ghi ngắn hơn nhé.');
    this.name = 'RecordingTooLargeError';
  }
}

/** Đọc bản ghi trên máy thành base64 để gửi lên máy chủ. */
export async function recordingBase64(uri: string, maxBytes = MESSAGE_MAX_BYTES): Promise<string> {
  const file = new File(uri);
  if (file.size > maxBytes) throw new RecordingTooLargeError();
  return file.base64();
}

/** Xoá bản ghi tạm sau khi đã gửi hoặc bỏ. */
export function discardRecording(uri: string | null): void {
  if (!uri) return;
  try {
    new File(uri).delete();
  } catch {
    // Tệp đã bị xoá hoặc nằm trong bộ nhớ tạm hệ thống tự dọn.
  }
}

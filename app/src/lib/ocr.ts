/**
 * Đọc chữ trong ảnh ngay trên máy (Apple Vision trên iOS, ML Kit trên Android), ảnh không gửi đi đâu để đọc.
 * Chữ đọc được gửi kèm ảnh để bộ luật trên máy chủ xét được tin nhắn lừa đảo mà không cần AI.
 *
 * Không bao giờ làm hỏng việc gửi ảnh: máy không đọc được, bản app cũ chưa có module, hay đọc quá lâu
 * thì trả null và ảnh vẫn được gửi như trước. iOS chưa chắc đọc đủ dấu tiếng Việt; máy chủ so khớp cả chữ không dấu.
 */

const TIMEOUT_MS = 4000;
const MAX_CHARS = 4000;

// Đọc lại cùng một ảnh (bấm "Thử lại") thì dùng kết quả cũ.
const textByUri = new Map<string, string | null>();

type Extractor = { isSupported: boolean; extractTextFromImage: (uri: string) => Promise<string[]> };

async function extractor(): Promise<Extractor | null> {
  try {
    // Nạp lúc cần: bản app build trước khi có module native thì lệnh này lỗi, bắt lại và bỏ qua.
    return await import('expo-text-extractor');
  } catch {
    return null;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((value) => resolve(value))
      .catch(() => resolve(null))
      .finally(() => clearTimeout(timer));
  });
}

/** Chữ trong ảnh, mỗi dòng một dòng; null khi không đọc được hoặc ảnh không có chữ. */
export async function readImageText(uri: string): Promise<string | null> {
  if (textByUri.has(uri)) return textByUri.get(uri) ?? null;
  const ocr = await extractor();
  if (!ocr?.isSupported) return null;
  const lines = await withTimeout(ocr.extractTextFromImage(uri), TIMEOUT_MS);
  const text =
    lines
      ?.map((line) => line.trim())
      .filter(Boolean)
      .join('\n')
      .slice(0, MAX_CHARS) || null;
  // Hết giờ thì không nhớ: lần thử lại có thể đọc kịp.
  if (lines !== null) textByUri.set(uri, text);
  return text;
}

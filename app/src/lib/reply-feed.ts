/**
 * Nút "hỏi ngay" cho luồng nhận câu trả lời của máy bố mẹ: thông báo đẩy "con vừa trả lời"
 * tới khi app đang mở thì hỏi máy chủ luôn, không chờ tới lượt hỏi định kỳ.
 */
const listeners = new Set<() => void>();

export function checkRepliesNow(): void {
  listeners.forEach((listener) => listener());
}

export function onCheckReplies(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

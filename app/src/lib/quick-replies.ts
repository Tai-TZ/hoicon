import type { Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

/** Câu bố mẹ hỏi bằng lời, không phải tin đáng ngờ hay ảnh: con chỉ cần trả lời, không cần cảnh giác. */
export function isPlainQuestion(event: Pick<AskEvent, 'kind' | 'risk' | 'image_url'>): boolean {
  return event.kind === 'other' && event.risk === 'yellow' && !event.image_url;
}

/** Câu trả lời một chạm cho người con, theo loại cảnh báo và cách xưng hô của gia đình. */
export function quickReplies(event: Pick<AskEvent, 'kind' | 'risk' | 'image_url'>, t: Titles): string[] {
  const callNow = `${t.Parent} chờ chút, ${t.child} gọi ngay`;
  if (event.kind === 'emergency') return [callNow, `${t.Parent} gọi 115 ngay nhé`];
  if (event.kind === 'scam' || event.risk === 'red') return [`${t.Child} ổn, ${t.parent} đừng chuyển tiền`, callNow];
  // Câu hỏi bằng lời ("Tuần này con có về không?"): "không sao đâu" không trả lời được gì.
  if (isPlainQuestion(event)) return [callNow, `${t.Child} đang bận, lát nữa ${t.child} trả lời ${t.parent} nhé`];
  return [`Việc này không sao đâu ${t.parent}`, callNow];
}

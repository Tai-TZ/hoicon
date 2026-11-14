import type { Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

/** Câu trả lời một chạm cho người con, theo loại cảnh báo và cách xưng hô của gia đình. */
export function quickReplies(event: Pick<AskEvent, 'kind' | 'risk'>, t: Titles): string[] {
  const callNow = `${t.Parent} chờ chút, ${t.child} gọi ngay`;
  if (event.kind === 'emergency') return [callNow, `${t.Parent} gọi 115 ngay nhé`];
  if (event.kind === 'scam' || event.risk === 'red') return [`${t.Child} ổn, ${t.parent} đừng chuyển tiền`, callNow];
  return [`Việc này không sao đâu ${t.parent}`, callNow];
}

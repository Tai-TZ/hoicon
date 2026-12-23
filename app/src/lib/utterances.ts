import { noteAudioSource, replyAudioSource } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import { clock, spokenTime } from '@/lib/format';
import { spokenReply } from '@/lib/recent-replies';
import { quietUntil } from '@/lib/ladder';
import type { Utterance } from '@/lib/speak';
import type { AskEvent, FamilySettings, Note, Reply } from '@/types/api';

/** Câu đọc to cho một kết quả: việc cần làm đọc trước phần giải thích, vì đó là thứ bố mẹ cần nghe đầu tiên. */
function spokenEvent(event: AskEvent, t: Titles): string {
  const parts = [event.risk === 'red' ? `${t.Parent} ơi, nguy hiểm. ${event.title}` : event.title];
  if (event.actions.length) parts.push(`${t.Parent} nhớ: ${event.actions.join('. ')}`);
  parts.push(event.answer);
  const quiet = quietUntil(event);
  if (quiet) parts.push(`${t.Child} đang trong giờ nghỉ, Hỏi Con sẽ báo lúc ${spokenTime(clock(quiet))}`);
  if (event.alert_status === 'delivered' || event.alert_status === 'seen') parts.push(`${t.Child} đã được báo`);
  if (event.alert_status === 'failed') parts.push(`Chưa báo được cho ${t.child}, ${t.parent} gọi ${t.child} nhé`);
  return parts.join('. ');
}

/** Cảnh báo lừa đảo, cấp cứu, kết quả Đỏ: không bao giờ đọc bằng giọng con. */
function safetyResult(event: AskEvent): boolean {
  return event.risk === 'red' || event.kind === 'scam' || event.kind === 'emergency';
}

/**
 * Cách đọc một kết quả. Trả lời từ lời con dặn: phát giọng thật nếu con đã ghi, không thì cho phép giọng con
 * do máy tạo. Câu trả lời thường chỉ dùng giọng con khi gia đình bật, và không bao giờ cho cảnh báo.
 */
export function eventUtterance(event: AskEvent, t: Titles, settings: FamilySettings, note: Note | null): Utterance {
  const text = spokenEvent(event, t);
  if (event.analyzer === 'note' && event.note_id && !safetyResult(event)) {
    return {
      text,
      recording: note?.has_audio ? noteAudioSource(note) : undefined,
      source: { kind: 'note', id: event.note_id },
    };
  }
  if (settings.child_voice_for_answers && !safetyResult(event)) return { text, source: { kind: 'event', id: event.id } };
  return { text };
}

/** Lời con nhắn: phát lời nhắn thoại nếu có, không thì đọc chữ (giọng con do máy tạo khi gia đình bật). */
export function replyUtterance(reply: Reply, t: Titles): Utterance {
  return {
    text: spokenReply(reply, t),
    recording: reply.has_audio ? replyAudioSource(reply) : undefined,
    source: reply.text ? { kind: 'reply', id: String(reply.id) } : undefined,
  };
}

/** Lời con dặn bố mẹ mở ra nghe. */
export function noteUtterance(note: Note): Utterance {
  return {
    text: note.answer,
    recording: note.has_audio ? noteAudioSource(note) : undefined,
    source: { kind: 'note', id: note.id },
  };
}

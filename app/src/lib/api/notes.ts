import { authedSource, request } from '@/lib/api/client';
import type { Note, NoteHint, NoteInput } from '@/types/api';

// Gửi kèm bản ghi giọng (tới 3 MB) có thể lâu khi mạng yếu.
const UPLOAD_TIMEOUT_MS = 60_000;

/** Lời con dặn của gia đình, mới nhất trước. */
export async function listNotes(): Promise<Note[]> {
  const data = await request<{ notes: Note[] }>('/notes');
  return data.notes;
}

/** Chuyện bố mẹ hỏi nhiều lần trong tuần mà chưa có lời dặn, hỏi nhiều nhất trước. */
export async function listNoteHints(): Promise<NoteHint[]> {
  const data = await request<{ hints: NoteHint[] }>('/notes/hints');
  return data.hints;
}

/** Bỏ qua một gợi ý: các câu đó không được gợi ý lại. */
export function closeNoteHint(eventIds: string[]): Promise<void> {
  return request<void>('/notes/hints/close', { method: 'POST', body: { event_ids: eventIds } });
}

export function createNote(input: NoteInput): Promise<Note> {
  return request<Note>('/notes', { method: 'POST', body: input, timeoutMs: UPLOAD_TIMEOUT_MS });
}

/** Không gửi `audio_base64` hay `remove_audio` thì giữ nguyên bản ghi đang có. */
export function updateNote(id: string, input: NoteInput): Promise<Note> {
  return request<Note>(`/notes/${encodeURIComponent(id)}`, { method: 'PUT', body: input, timeoutMs: UPLOAD_TIMEOUT_MS });
}

export function deleteNote(id: string): Promise<void> {
  return request<void>(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Giọng thật con đã ghi cho lời dặn, tải kèm khoá đăng nhập. */
export function noteAudioSource(note: Pick<Note, 'id' | 'audio_url'>): { uri: string; headers: Record<string, string> } {
  return authedSource(note.audio_url ?? `notes/${encodeURIComponent(note.id)}/audio`);
}

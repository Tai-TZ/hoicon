import { listNotes } from '@/lib/api';
import { createStore } from '@/lib/store';
import type { Note } from '@/types/api';

/** Lời con dặn của gia đình (chỉ giữ trong bộ nhớ). null: chưa tải lần nào. */
export const noteStore = createStore<Note[] | null>(null);

export async function syncNotes(): Promise<Note[]> {
  const notes = await listNotes();
  noteStore.set(notes);
  return notes;
}

/** Tìm một lời dặn: trong bản đã tải, không có thì tải lại một lần. */
export async function findNote(id: string): Promise<Note | null> {
  const cached = noteStore.get()?.find((note) => note.id === id);
  if (cached) return cached;
  try {
    return (await syncNotes()).find((note) => note.id === id) ?? null;
  } catch {
    return null;
  }
}

export function clearNoteCache(): void {
  noteStore.set(null);
}

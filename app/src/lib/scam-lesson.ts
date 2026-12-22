import { getScamLesson } from '@/lib/api';
import { cachedStore } from '@/lib/cached-store';
import { StorageKeys } from '@/lib/storage-keys';
import type { ScamLesson } from '@/types/api';

/** Bài tuần này, có bản sao để mất mạng vẫn mở được. */
export const scamLessonStore = cachedStore<ScamLesson>(StorageKeys.scamLesson);
/** Tuần (thứ Hai, YYYY-MM-DD) đã xem xong trên máy này; chỉ lưu trên máy, không báo ai. */
export const lessonDoneStore = cachedStore<string>(StorageKeys.scamLessonDone);

export function loadScamLesson(): void {
  scamLessonStore.load();
  lessonDoneStore.load();
}

export async function syncScamLesson(): Promise<ScamLesson> {
  const lesson = await getScamLesson();
  scamLessonStore.set(lesson);
  return lesson;
}

export function clearScamLesson(): void {
  scamLessonStore.clear();
  lessonDoneStore.clear();
}

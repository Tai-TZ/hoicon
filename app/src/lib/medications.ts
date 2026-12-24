import { listMedications } from '@/lib/api';
import { cachedStore } from '@/lib/cached-store';
import { StorageKeys } from '@/lib/storage-keys';
import type { Medication } from '@/types/api';

/** Thuốc đang dùng (đã xác nhận). Có bản sao trên máy để mất mạng vẫn xem và vẫn nhắc được. */
export const medicationStore = cachedStore<Medication[]>(StorageKeys.medications);

/** Tải lịch thuốc mới nhất. Lời nhắc trên máy bố mẹ do `refreshReminders` đặt lại. */
export async function syncMedications(): Promise<Medication[]> {
  const meds = await listMedications();
  medicationStore.set(meds);
  return meds;
}

/** "Amlodipin 5mg 1 viên". Thuốc chưa rõ của ai thì nói luôn, để không ai uống nhầm thuốc của người kia. */
export function medLine(med: Pick<Medication, 'drug' | 'dose' | 'member_id'>): string {
  const name = [med.drug, med.dose].filter(Boolean).join(' ');
  return med.member_id === null ? `${name} (chưa rõ của ai)` : name;
}

export interface DoseSlot {
  time: string;
  meds: Medication[];
}

/** Gom thuốc theo giờ uống, sắp theo giờ trong ngày. */
export function slotsOf(meds: readonly Medication[]): DoseSlot[] {
  const byTime = new Map<string, Medication[]>();
  for (const med of meds) {
    for (const time of med.times) byTime.set(time, [...(byTime.get(time) ?? []), med]);
  }
  return [...byTime.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([time, list]) => ({ time, meds: list }));
}

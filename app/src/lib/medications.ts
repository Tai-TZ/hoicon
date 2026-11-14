import AsyncStorage from '@react-native-async-storage/async-storage';

import { listMedications } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import { scheduleMedicationReminders } from '@/lib/notifications';
import { StorageKeys } from '@/lib/storage-keys';
import { createStore } from '@/lib/store';
import type { Medication } from '@/types/api';

/** Thuốc đang dùng. null: chưa tải lần nào trên máy này. Lưu bản sao để mất mạng vẫn xem được. */
export const medicationStore = createStore<Medication[] | null>(null);

let loaded = false;

export function loadCachedMedications(): void {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(StorageKeys.medications)
    .then((raw) => {
      if (raw && medicationStore.get() === null) medicationStore.set(JSON.parse(raw) as Medication[]);
    })
    .catch(() => undefined);
}

/**
 * Tải lịch thuốc mới nhất. Truyền `remind` trên máy bố mẹ để đặt lại lời nhắc hằng ngày.
 * Gọi khi mở app và ngay sau khi xác nhận một đơn thuốc.
 */
export async function syncMedications(remind: Pick<Titles, 'parent'> | null): Promise<Medication[]> {
  const meds = await listMedications();
  medicationStore.set(meds);
  AsyncStorage.setItem(StorageKeys.medications, JSON.stringify(meds)).catch(() => undefined);
  if (remind) {
    await scheduleMedicationReminders(meds, remind).catch((e: unknown) => {
      if (__DEV__) console.warn('[thuốc] Chưa đặt được lời nhắc', e);
    });
  }
  return meds;
}

export function clearMedicationCache(): void {
  loaded = false;
  medicationStore.set(null);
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

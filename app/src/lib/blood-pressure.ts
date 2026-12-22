import { listBloodPressures } from '@/lib/api';
import { cachedStore } from '@/lib/cached-store';
import { StorageKeys } from '@/lib/storage-keys';
import type { BloodPressureEntry, BloodPressureLevel, BloodPressureReading } from '@/types/api';

export const BLOOD_PRESSURE_DAYS = 30;

/** Các lần đo 30 ngày gần nhất, mới nhất trước. */
export const bloodPressureStore = cachedStore<BloodPressureEntry[]>(StorageKeys.bloodPressure);

export async function syncBloodPressures(): Promise<BloodPressureEntry[]> {
  const entries = await listBloodPressures(BLOOD_PRESSURE_DAYS);
  bloodPressureStore.set(entries);
  return entries;
}

/** Mốc "cao" khi đo ở nhà (NHS), vẽ thành hai đường trên biểu đồ. */
export const HIGH_AT_HOME = { systolic: 135, diastolic: 85 } as const;

/**
 * Xếp mức ngay trên máy, để mất mạng vẫn nhắc được khi số rất cao. Phải giống `level_of` ở
 * backend/src/services/blood_pressure.py (nguồn của các mốc ghi ở đó).
 */
export function levelOf({ systolic, diastolic }: Pick<BloodPressureReading, 'systolic' | 'diastolic'>): BloodPressureLevel {
  if (systolic > 180 || diastolic > 120) return 'very_high';
  if (systolic >= HIGH_AT_HOME.systolic || diastolic >= HIGH_AT_HOME.diastolic) return 'high';
  if (systolic < 90 || diastolic < 60) return 'low';
  return 'normal';
}

export const LEVEL_LABEL: Record<BloodPressureLevel, string> = {
  very_high: 'Rất cao',
  high: 'Cao',
  normal: 'Bình thường',
  low: 'Thấp',
};

/** Một lần đo đang ghi. `requestId` giữ nguyên khi gửi lại để không ghi trùng; `entryId` có khi máy chủ đã nhận. */
export interface Measurement {
  reading: BloodPressureReading;
  requestId: string;
  entryId: string | null;
  status: 'sending' | 'saved' | 'failed';
}

export type ReadingField = 'systolic' | 'diastolic' | 'pulse';

// Cùng khoảng với `Reading` ở máy chủ.
const RANGE: Record<ReadingField, readonly [number, number]> = {
  systolic: [50, 300],
  diastolic: [30, 200],
  pulse: [30, 220],
};

export function inRange(field: ReadingField, digits: string): boolean {
  const [min, max] = RANGE[field];
  const value = Number(digits);
  return digits !== '' && value >= min && value <= max;
}

/** Gõ đủ số chưa: bắt đầu bằng 1, 2 (và 3 với số trên) thì có ba chữ số, còn lại hai chữ số. */
export function isComplete(field: ReadingField, digits: string): boolean {
  const three = field === 'systolic' ? '123' : '12';
  return digits.length >= (three.includes(digits[0] ?? '') ? 3 : 2);
}

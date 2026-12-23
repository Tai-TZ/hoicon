import AsyncStorage from '@react-native-async-storage/async-storage';

import { addBloodPressure, ApiError, reportBloodPressureSymptoms } from '@/lib/api';
import { BLOOD_PRESSURE_DAYS, bloodPressureStore } from '@/lib/blood-pressure';
import { StorageKeys } from '@/lib/storage-keys';
import { createStore, type ReadableStore } from '@/lib/store';
import type { BloodPressureEntry, BloodPressureReading } from '@/types/api';

/**
 * Hàng chờ gửi số đo huyết áp. Số và lời báo "có dấu hiệu" ghi xuống máy trước rồi mới gửi, nên mất mạng
 * hay đóng app giữa chừng cũng không mất: có mạng là gửi tiếp, máy chủ ghi đúng giờ đo.
 */
export interface PendingReading {
  requestId: string;
  reading: BloodPressureReading;
  /** Lúc đo, theo đồng hồ máy này. */
  takenAt: number;
  /** Có khi máy chủ đã nhận số đo. */
  entryId: string | null;
  /** Bố mẹ bấm "Có dấu hiệu" mà chưa báo được cho con. */
  symptoms: boolean;
  /** Lần gửi gần nhất không được. */
  failed: boolean;
}

const RETRY_MS = 5000;
// Máy chủ từ chối (quá nhiều lượt, dữ liệu lạ): gửi dồn cũng vô ích, để lâu hơn rồi thử lại.
const REFUSED_RETRY_MS = 5 * 60_000;
// Máy chủ không nhận số cũ hơn; sổ cũng chỉ hiện chừng này ngày.
const MAX_AGE_MS = BLOOD_PRESSURE_DAYS * 24 * 3600 * 1000;

const store = createStore<readonly PendingReading[]>([]);
export const pressureOutbox: ReadableStore<readonly PendingReading[]> = store;

let loading: Promise<void> | null = null;
let sending = false;
let retry: ReturnType<typeof setTimeout> | undefined;
// Tăng khi rời gia đình: lượt gửi đang dở của gia đình cũ không được ghi lại gì nữa.
let generation = 0;

function save(items: readonly PendingReading[]): Promise<void> {
  store.set(items);
  return AsyncStorage.setItem(StorageKeys.pressureOutbox, JSON.stringify(items)).catch(() => undefined);
}

const patch = (requestId: string, change: Partial<PendingReading>) =>
  save(store.get().map((item) => (item.requestId === requestId ? { ...item, ...change } : item)));

const drop = (requestId: string) => save(store.get().filter((item) => item.requestId !== requestId));

/** Đọc các số còn chờ từ lần mở app trước, giữ cả số vừa thêm trong lúc đang đọc. */
function load(): Promise<void> {
  const started = generation;
  loading ??= AsyncStorage.getItem(StorageKeys.pressureOutbox)
    .then((raw) => {
      if (!raw || started !== generation) return;
      const added = store.get();
      const known = new Set(added.map((item) => item.requestId));
      const saved = (JSON.parse(raw) as PendingReading[]).filter((item) => !known.has(item.requestId));
      if (saved.length) return save([...saved, ...added]);
    })
    .catch(() => undefined);
  return loading;
}

function remember(entry: BloodPressureEntry): void {
  const others = (bloodPressureStore.get() ?? []).filter((e) => e.id !== entry.id);
  bloodPressureStore.set([entry, ...others].sort((a, b) => Date.parse(b.measured_at) - Date.parse(a.measured_at)));
}

/** Gửi một số đo. Chưa được thì giữ lại trong hàng, trả số mili giây nên chờ trước khi gửi lại; xong thì trả 0. */
async function deliver(item: PendingReading, started: number): Promise<number> {
  const { requestId } = item;
  const age = Math.max(0, Date.now() - item.takenAt);
  if (age >= MAX_AGE_MS) {
    await drop(requestId);
    return 0;
  }
  try {
    let { entryId } = item;
    if (!entryId) {
      const entry = await addBloodPressure(item.reading, requestId, Math.floor(age / 1000));
      if (started !== generation) return 0;
      remember(entry);
      entryId = entry.id;
      await patch(requestId, { entryId, failed: false });
    }
    // Đọc lại từ kho: bố mẹ có thể vừa bấm "Có dấu hiệu" trong lúc số đang gửi.
    if (store.get().find((i) => i.requestId === requestId)?.symptoms) {
      const entry = await reportBloodPressureSymptoms(entryId);
      if (started !== generation) return 0;
      remember(entry);
    }
    await drop(requestId);
    return 0;
  } catch (error) {
    if (started !== generation) return 0;
    const kind = error instanceof ApiError ? error.kind : 'network';
    // Con đã xoá lần đo này: không còn gì để báo.
    if (item.entryId && kind === 'not_found') {
      await drop(requestId);
      return 0;
    }
    await patch(requestId, { failed: true });
    return ['network', 'timeout', 'unavailable', 'server'].includes(kind) ? RETRY_MS : REFUSED_RETRY_MS;
  }
}

/** Gửi hết các số còn chờ, theo thứ tự đo. Chưa được thì tự thử lại khi app còn mở. */
export async function flushPressureOutbox(): Promise<void> {
  await load();
  if (sending) return;
  sending = true;
  clearTimeout(retry);
  const started = generation;
  let wait = RETRY_MS;
  try {
    // Mỗi vòng lấy lại danh sách: số mới có thể vào hàng trong lúc đang gửi.
    const tried = new Set<string>();
    for (;;) {
      const next = store.get().find((item) => !tried.has(item.requestId));
      if (!next || started !== generation) break;
      tried.add(next.requestId);
      wait = (await deliver(next, started)) || wait;
    }
  } finally {
    sending = false;
  }
  if (store.get().length) retry = setTimeout(() => void flushPressureOutbox(), wait);
}

/** Ghi một số vừa đo xuống máy rồi gửi. */
export async function queueReading(requestId: string, reading: BloodPressureReading): Promise<void> {
  // Phải đọc xong hàng cũ trước, không thì ghi đè mất số còn chờ.
  await load();
  const item: PendingReading = { requestId, reading, takenAt: Date.now(), entryId: null, symptoms: false, failed: false };
  await save([...store.get(), item]);
  await flushPressureOutbox();
}

/** Bố mẹ bấm "Có dấu hiệu" cho lần đo `requestId`: báo khẩn các con, chưa có mạng thì báo ngay khi có. */
export async function queueSymptoms(requestId: string, reading: BloodPressureReading): Promise<void> {
  await load();
  if (store.get().some((item) => item.requestId === requestId)) {
    await patch(requestId, { symptoms: true });
  } else {
    // Số đã gửi xong: xếp lại đúng yêu cầu cũ. Máy chủ nhận ra `requestId` nên trả lần đo đã ghi, không ghi thêm.
    await save([...store.get(), { requestId, reading, takenAt: Date.now(), entryId: null, symptoms: true, failed: false }]);
  }
  await flushPressureOutbox();
}

export function clearPressureOutbox(): void {
  generation++;
  clearTimeout(retry);
  loading = null;
  store.set([]);
}

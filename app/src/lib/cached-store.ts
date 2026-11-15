import AsyncStorage from '@react-native-async-storage/async-storage';

import { createStore, type ReadableStore } from '@/lib/store';

/** Kho có bản sao trong AsyncStorage: mở app khi mất mạng vẫn có dữ liệu lần trước. null: chưa có gì. */
export interface CachedStore<T> extends ReadableStore<T | null> {
  set(value: T): void;
  /** Đọc bản sao trên máy (một lần) nếu chưa có dữ liệu mới hơn. */
  load(): void;
  /** Quên trong bộ nhớ (khi rời gia đình; bản sao trên máy do phiên đăng nhập xoá). */
  clear(): void;
}

export function cachedStore<T>(key: string): CachedStore<T> {
  const store = createStore<T | null>(null);
  let loaded = false;
  return {
    get: store.get,
    subscribe: store.subscribe,
    load() {
      if (loaded) return;
      loaded = true;
      AsyncStorage.getItem(key)
        .then((raw) => {
          if (raw && store.get() === null) store.set(JSON.parse(raw) as T);
        })
        .catch(() => undefined);
    },
    set(value) {
      store.set(value);
      AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
    },
    clear() {
      loaded = false;
      store.set(null);
    },
  };
}

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Gọi `tick` ngay khi màn hình hiện ra, rồi lặp lại mỗi `intervalMs` trong lúc màn hình đang hiện
 * và app không chạy nền. Lần trước chưa xong thì bỏ qua lượt này.
 */
export function useFocusedPolling(tick: () => Promise<unknown>, intervalMs: number, enabled = true): void {
  const latest = useRef(tick);
  useEffect(() => {
    latest.current = tick;
  });

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let busy = false;
      const run = async () => {
        if (busy || AppState.currentState === 'background') return;
        busy = true;
        try {
          await latest.current();
        } catch {
          // Lỗi tạm thời (mất mạng): lượt sau thử lại.
        } finally {
          busy = false;
        }
      };
      run();
      const timer = setInterval(run, intervalMs);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') run();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [enabled, intervalMs]),
  );
}

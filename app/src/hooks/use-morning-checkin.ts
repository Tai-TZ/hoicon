import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { listCheckins } from '@/lib/api';
import { answeredToday, askedOn, markAsked } from '@/lib/checkins';
import { minutesOf } from '@/lib/format';
import { vietnamNow } from '@/lib/vn-time';

/**
 * Máy bố mẹ: mở app (hoặc quay lại app) sau giờ hỏi thăm mà hôm nay chưa trả lời thì hiện màn hình hỏi thăm.
 * Mỗi ngày chỉ hỏi một lần; gia đình tắt hỏi thăm thì không hỏi. Mất mạng thì để lần mở sau.
 */
export function useMorningCheckin(enabled: boolean, time: string, memberId: string | null): void {
  const router = useRouter();

  useEffect(() => {
    if (!enabled || !memberId) return;
    let cancelled = false;
    let busy = false;

    const maybeAsk = async () => {
      if (busy) return;
      busy = true;
      try {
        const { day, minutes } = vietnamNow();
        if (minutes < minutesOf(time) || (await askedOn(day))) return;
        const today = await listCheckins(1);
        if (cancelled) return;
        markAsked(day);
        if (!answeredToday(today, memberId, day)) router.push('/parent/checkin');
      } catch {
        // Mất mạng: lần mở app sau hỏi lại.
      } finally {
        busy = false;
      }
    };

    maybeAsk();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') maybeAsk();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [enabled, time, memberId, router]);
}

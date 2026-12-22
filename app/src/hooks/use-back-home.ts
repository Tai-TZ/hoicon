import { useRouter } from 'expo-router';

import { stopSpeaking } from '@/lib/speak';

/** Nút "Quay lại" trên máy bố mẹ: ngừng đọc, lùi một màn hình, không có gì để lùi thì về màn hình chính. */
export function useBackHome(): () => void {
  const router = useRouter();
  return () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };
}

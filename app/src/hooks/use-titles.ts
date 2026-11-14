import { useMemo } from 'react';

import { titlesOf, type Titles } from '@/lib/honorific';
import { useSession } from '@/lib/session';

/** Cách xưng hô của gia đình đang dùng máy (mặc định "mẹ" và "con" khi chưa có). */
export function useTitles(): Titles {
  const { family, members } = useSession();
  return useMemo(() => titlesOf(family, members), [family, members]);
}

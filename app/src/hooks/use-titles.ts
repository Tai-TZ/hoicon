import { useMemo } from 'react';

import { titlesAbout, titlesOf, type Titles } from '@/lib/honorific';
import { useSession } from '@/lib/session';

/**
 * Cách xưng hô của gia đình đang dùng máy (mặc định "mẹ" và "con" khi chưa có).
 * Màn hình của máy con nói về một người bố mẹ thì truyền mã người đó.
 */
export function useTitles(aboutId?: string): Titles {
  const { family, member, members } = useSession();
  return useMemo(() => titlesAbout(titlesOf(family, members, member), aboutId), [family, members, member, aboutId]);
}

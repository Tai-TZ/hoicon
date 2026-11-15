import { useMemo } from 'react';

import { familySettingsOf } from '@/lib/settings';
import { useSession } from '@/lib/session';
import type { FamilySettings } from '@/types/api';

/** Cài đặt chung của gia đình (giọng đọc, tốc độ, cỡ chữ trên máy bố mẹ), có giá trị mặc định. */
export function useFamilySettings(): FamilySettings {
  const { family } = useSession();
  return useMemo(() => familySettingsOf(family), [family]);
}

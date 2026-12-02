import { useState } from 'react';

import { useFamilySettings } from '@/hooks/use-family-settings';
import { errorMessage, updateFamilySettings } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { FamilySettings, VoiceProposal } from '@/types/api';

/** Bỏ khỏi bản nháp các trường đã lưu xong, trừ khi người dùng đã đổi tiếp sang giá trị khác. */
function settle(draft: Partial<FamilySettings>, saved: Partial<FamilySettings>): Partial<FamilySettings> {
  const next: Partial<FamilySettings> = { ...draft };
  for (const key of Object.keys(saved) as (keyof FamilySettings)[]) {
    if (next[key] === saved[key]) delete next[key];
  }
  return next;
}

/**
 * Sửa cài đặt chung của gia đình: hiện giá trị mới ngay, lưu lên máy chủ ở nền,
 * lỗi thì trả về giá trị cũ và báo lỗi. Giọng mới đang chờ bố mẹ đồng ý thì hiện như đã chọn (`proposal`).
 */
export function useFamilySettingsEditor(): {
  value: FamilySettings;
  update: (patch: Partial<FamilySettings>) => void;
  error: string | null;
  proposal: VoiceProposal | null;
} {
  const saved = useFamilySettings();
  const { refresh, family } = useSession();
  const proposal = family?.voice_proposal ?? null;
  const [draft, setDraft] = useState<Partial<FamilySettings>>({});
  const [error, setError] = useState<string | null>(null);

  const update = (patch: Partial<FamilySettings>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...patch }));
    updateFamilySettings(patch)
      .then(() => refresh())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được cài đặt, thử lại nhé.')))
      .finally(() => setDraft((d) => settle(d, patch)));
  };

  return { value: { ...saved, ...proposal?.changes, ...draft }, update, error, proposal };
}

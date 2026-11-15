import { useState } from 'react';

import { errorMessage, updateMySettings } from '@/lib/api';
import { useSession } from '@/lib/session';
import { memberSettingsOf } from '@/lib/settings';
import type { MemberSettings } from '@/types/api';

/**
 * Sửa cài đặt riêng của người đang dùng máy (giờ yên lặng, bản tin buổi tối). Máy chủ chỉ đổi đúng các trường
 * gửi lên, nên mỗi lần chỉ gửi phần vừa đổi. Hiện giá trị mới ngay; lỗi thì trả về giá trị cũ và báo lỗi.
 */
export function useMemberSettingsEditor(): {
  value: MemberSettings;
  update: (patch: Partial<MemberSettings>) => void;
  busy: boolean;
  error: string | null;
} {
  const { member, refresh } = useSession();
  const [draft, setDraft] = useState<Partial<MemberSettings>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (patch: Partial<MemberSettings>) => {
    setError(null);
    setBusy(true);
    setDraft((d) => ({ ...d, ...patch }));
    updateMySettings(patch)
      .then(() => refresh())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => {
        setBusy(false);
        setDraft((d) => {
          const next = { ...d };
          for (const key of Object.keys(patch) as (keyof MemberSettings)[]) {
            if (next[key] === patch[key]) delete next[key];
          }
          return next;
        });
      });
  };

  return { value: { ...memberSettingsOf(member), ...draft }, update, busy, error };
}

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Page } from '@/components/child/page';
import { OptionGroup } from '@/components/form';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, updateFamily } from '@/lib/api';
import { capitalize, CHILD_TITLES, PARENT_TITLES } from '@/lib/honorific';
import { useSession } from '@/lib/session';
import type { ChildTitle, ParentTitle } from '@/types/api';

/** Đổi cách xưng hô: Hỏi Con nói với bố mẹ và đọc to theo cách gọi này. */
export default function TitlesScreen() {
  const router = useRouter();
  const t = useTitles();
  const { refresh } = useSession();
  const [parent, setParent] = useState<ParentTitle>(t.parent);
  const [child, setChild] = useState<ChildTitle>(t.child);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    setBusy(true);
    setError(null);
    updateFamily({ parent_title: parent, child_title: child })
      .then(() => refresh())
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  return (
    <Page>
      <OptionGroup label="Gọi bố mẹ là" options={PARENT_TITLES} value={parent} onChange={setParent} format={capitalize} />
      <OptionGroup label="Gọi bạn là" options={CHILD_TITLES} value={child} onChange={setChild} format={capitalize} />
      <Card color={Colors.primarySoft}>
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Máy của bố mẹ sẽ nói, ví dụ:
        </Txt>
        <Txt weight="semibold">
          “{capitalize(child)} đang xem giúp {parent}, {parent} chờ {child} một chút nhé.”
        </Txt>
      </Card>
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton label={busy ? 'Đang lưu…' : 'Lưu'} icon="check" height={Touch.child + 4} fontSize={FontSize.sub} disabled={busy} onPress={save} />
    </Page>
  );
}

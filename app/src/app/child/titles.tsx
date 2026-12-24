import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Page } from '@/components/child/page';
import { OptionGroup } from '@/components/form';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, updateFamily, updateMember } from '@/lib/api';
import { capitalize, CHILD_TITLES, PARENT_TITLES } from '@/lib/honorific';
import { useSession } from '@/lib/session';
import type { ChildTitle, ParentTitle } from '@/types/api';

/**
 * Đổi cách xưng hô: Hỏi Con nói với bố mẹ và đọc to theo cách gọi này. Nhà có cả bố và mẹ thì mỗi người một cách gọi,
 * máy của ai gọi đúng người đó.
 */
export default function TitlesScreen() {
  const router = useRouter();
  const t = useTitles();
  const { family, refresh } = useSession();
  // Nhà một người (hoặc chưa có ai): đổi cách gọi chung. Nhà nhiều người: đổi của từng người.
  const several = t.parents.length > 1;
  const [common, setCommon] = useState<ParentTitle>(t.parents[0]?.title ?? family?.parent_title ?? 'mẹ');
  const [own, setOwn] = useState<Record<string, ParentTitle>>(() => Object.fromEntries(t.parents.map((p) => [p.id, p.title])));
  const [child, setChild] = useState<ChildTitle>(t.child);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    setBusy(true);
    setError(null);
    const changed = several ? t.parents.filter((p) => own[p.id] && own[p.id] !== p.title) : [];
    updateFamily({ parent_title: several ? undefined : common, child_title: child })
      .then(() => Promise.all(changed.map((p) => updateMember(p.id, { title: own[p.id] }))))
      .then(() => refresh())
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  return (
    <Page>
      {several ? (
        t.parents.map((p) => (
          <OptionGroup
            key={p.id}
            label={`Gọi ${p.display_name} là`}
            options={PARENT_TITLES}
            value={own[p.id] ?? p.title}
            onChange={(title) => setOwn((prev) => ({ ...prev, [p.id]: title }))}
            format={capitalize}
          />
        ))
      ) : (
        <OptionGroup label="Gọi bố mẹ là" options={PARENT_TITLES} value={common} onChange={setCommon} format={capitalize} />
      )}
      <OptionGroup label="Gọi bạn là" options={CHILD_TITLES} value={child} onChange={setChild} format={capitalize} />
      <Card color={Colors.primarySoft}>
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {several ? 'Máy của từng người sẽ nói, ví dụ:' : 'Máy của bố mẹ sẽ nói, ví dụ:'}
        </Txt>
        {(several ? [...new Set(t.parents.map((p) => own[p.id] ?? p.title))] : [common]).map((title) => (
          <Txt key={title} weight="semibold">
            “{capitalize(child)} đang xem giúp {title}, {title} chờ {child} một chút nhé.”
          </Txt>
        ))}
      </Card>
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton label={busy ? 'Đang lưu…' : 'Lưu'} icon="check" height={Touch.child + 4} fontSize={FontSize.sub} disabled={busy} onPress={save} />
    </Page>
  );
}

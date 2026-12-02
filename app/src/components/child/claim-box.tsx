import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { claimEvent, errorMessage, releaseEvent } from '@/lib/api';
import { clock } from '@/lib/format';
import type { Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

/**
 * "Tôi nhận việc này": nhà nhiều con thì mọi người biết đã có người lo, không gọi bố mẹ trùng nhau,
 * và Hỏi Con thôi chuyển việc cho người tiếp theo.
 */
export function ClaimBox({ event, selfId, t, onChange }: { event: AskEvent; selfId: string | null; t: Titles; onChange: (event: AskEvent) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = !!event.claimed_by_id && event.claimed_by_id === selfId;

  const run = (action: (id: string) => Promise<AskEvent>) => {
    setBusy(true);
    setError(null);
    action(event.id)
      .then(onChange)
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa gửi được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  return (
    <Card color={event.claimed_by ? Colors.primarySoft : Colors.surface}>
      {event.claimed_by ? (
        <View style={styles.row}>
          <Icon name="checkCircle" size={20} color={Colors.primary} />
          <Txt weight="bold" style={styles.flex}>
            {mine ? 'Bạn đã nhận việc này' : `${event.claimed_by} đã nhận việc này`}
            {event.claimed_at ? ` lúc ${clock(event.claimed_at)}` : ''}
          </Txt>
        </View>
      ) : (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Bạn lo việc này cho {t.parent}? Bấm nhận để mọi người biết, khỏi gọi trùng.
        </Txt>
      )}
      {!event.claimed_by && <SmallButton label={busy ? 'Đang gửi…' : 'Tôi nhận việc này'} icon="check" tone="primary" disabled={busy} onPress={() => run(claimEvent)} />}
      {mine && <SmallButton label="Trả lại việc này" disabled={busy} onPress={() => run(releaseEvent)} />}
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

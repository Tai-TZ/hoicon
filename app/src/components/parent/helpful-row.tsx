import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { markHelpful } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import { say } from '@/lib/speak';
import type { AskEvent } from '@/types/api';

/**
 * "Câu trả lời có giúp mẹ không?": một hàng, hai nút to, không bắt buộc. Hiện một lần cho mỗi câu
 * (đã trả lời thì thôi). Chỉ để đo Hỏi Con có ích không; không gửi thông báo cho ai.
 */
export function HelpfulRow({ event, t }: { event: Pick<AskEvent, 'id' | 'helpful'>; t: Titles }) {
  const [answer, setAnswer] = useState<boolean | null>(null);
  if (event.helpful !== null && answer === null) return null;

  const choose = (helpful: boolean) => {
    setAnswer(helpful);
    markHelpful(event.id, helpful).catch(() => undefined);
    say(helpful ? `Cảm ơn ${t.parent}.` : `Cảm ơn ${t.parent}, ${t.child} sẽ xem lại câu này.`);
  };

  return (
    <Card>
      {answer === null ? (
        <>
          <Txt size={FontSize.parentBody} weight="bold" center>
            Câu trả lời có giúp {t.parent} không?
          </Txt>
          <View style={styles.row}>
            <BigButton label="Có" icon="thumbUp" tone="soft" height={Touch.parent} fontSize={26} style={styles.half} onPress={() => choose(true)} />
            <BigButton label="Không" icon="thumbDown" tone="paper" height={Touch.parent} fontSize={26} style={styles.half} onPress={() => choose(false)} />
          </View>
        </>
      ) : (
        <Txt size={FontSize.parentBody} weight="semibold" color={Colors.primary} center>
          {answer ? `Cảm ơn ${t.parent}!` : `Cảm ơn ${t.parent}, ${t.child} sẽ xem lại câu này.`}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three },
  half: { flex: 1 },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BigButton, Card, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import type { IconName } from '@/constants/icons';
import { reportContent } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import { say } from '@/lib/speak';
import type { AskEvent, ContentReportReason } from '@/types/api';

const CHOICES: { reason: ContentReportReason; label: string; icon: IconName }[] = [
  { reason: 'wrong', label: 'Nói sai', icon: 'thumbDown' },
  { reason: 'harmful', label: 'Có thể gây hại', icon: 'warning' },
  { reason: 'offensive', label: 'Khó nghe, không phù hợp', icon: 'bellOff' },
];

type State = 'closed' | 'open' | 'sending' | 'sent' | 'failed';

/**
 * Báo câu trả lời sai hoặc không phù hợp, ngay trong app (điều kiện của Google Play cho nội dung do AI tạo).
 * Dòng chữ nhỏ để không lỡ tay; bấm mới hiện ba nút to. Người con được báo để xem lại câu đó cùng bố mẹ.
 */
export function ContentReport({ event, t }: { event: Pick<AskEvent, 'id' | 'content_reported'>; t: Titles }) {
  const [state, setState] = useState<State>(event.content_reported ? 'sent' : 'closed');

  const send = (reason: ContentReportReason) => {
    setState('sending');
    reportContent(event.id, reason)
      .then(() => {
        setState('sent');
        say(`Đã báo. Cảm ơn ${t.parent}, ${t.child} sẽ xem lại câu này.`);
      })
      .catch(() => {
        setState('failed');
        say(`Chưa gửi được. ${t.Parent} thử lại nhé.`);
      });
  };

  if (state === 'closed') {
    return <TextLink label="Báo câu trả lời này" color={Colors.hint} size={FontSize.parentBody} center onPress={() => setState('open')} />;
  }
  if (state === 'sent') {
    return (
      <Txt size={FontSize.parentBody} weight="semibold" color={Colors.primary} center>
        Đã báo câu trả lời này cho {t.child} và Hỏi Con.
      </Txt>
    );
  }
  return (
    <Card>
      <Txt size={FontSize.parentBody} weight="bold" center>
        Câu trả lời này thế nào?
      </Txt>
      {state === 'failed' && (
        <Txt size={FontSize.parentBody} color={Colors.dangerText} center>
          Chưa gửi được. {t.Parent} thử lại nhé.
        </Txt>
      )}
      <View style={styles.list}>
        {CHOICES.map((choice) => (
          <BigButton
            key={choice.reason}
            label={choice.label}
            icon={choice.icon}
            tone="paper"
            height={Touch.parent}
            fontSize={24}
            disabled={state === 'sending'}
            onPress={() => send(choice.reason)}
          />
        ))}
      </View>
      <TextLink label="Thôi, không báo" color={Colors.hint} size={FontSize.parentBody} center onPress={() => setState('closed')} />
    </Card>
  );
}

/** Câu trả lời do trợ lý AI viết (không phải luật có sẵn, lời con dặn hay thông tin gia đình): ghi rõ là có thể sai. */
export function AiNotice({ t }: { t: Titles }) {
  return (
    <Txt size={FontSize.sub} color={Colors.textMuted}>
      Trợ lý AI trả lời, có thể sai. Việc quan trọng {t.parent} hỏi lại {t.child} nhé.
    </Txt>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
});

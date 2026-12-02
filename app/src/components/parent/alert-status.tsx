import { StyleSheet, View } from 'react-native';

import { LoadingDots } from '@/components/loading';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { clock } from '@/lib/format';
import { childLabel, type Titles } from '@/lib/honorific';
import { type LadderStep, ladderSteps } from '@/lib/ladder';
import { call } from '@/lib/speak';
import type { AskEvent } from '@/types/api';

const STEP_COLOR = {
  done: Colors.primary,
  now: Colors.text,
  next: Colors.textMuted,
  warn: Colors.warnText,
} as const;

function StepMark({ step }: { step: LadderStep }) {
  switch (step.state) {
    case 'done':
      return <Icon name="checkCircle" size={26} color={Colors.primary} />;
    case 'warn':
      return <Icon name="warning" size={26} color={Colors.warnText} />;
    case 'now':
      return <LoadingDots size={7} />;
    default:
      return <View style={styles.hollow} />;
  }
}

/** Thang chuyển tiếp: từng bước, bước nào xong, đang chờ bước nào, bố mẹ nên làm gì. */
function Ladder({ steps, t }: { steps: LadderStep[]; t: Titles }) {
  const warn = steps.some((s) => s.state === 'warn');
  return (
    <Card color={warn ? Colors.warnSoft : Colors.surface}>
      <Txt size={FontSize.parentBody} weight="bold">
        {t.Parent} đang chờ ai?
      </Txt>
      {steps.map((step) => (
        <View key={step.key} style={styles.step}>
          <View style={styles.mark}>
            <StepMark step={step} />
          </View>
          <Txt
            size={step.state === 'now' || step.state === 'warn' ? FontSize.parentBody : FontSize.sub}
            weight={step.state === 'now' || step.state === 'warn' ? 'bold' : 'regular'}
            color={STEP_COLOR[step.state]}
            style={styles.text}>
            {step.text}
          </Txt>
        </View>
      ))}
      {steps.some((s) => s.call115) && (
        <BigButton label="Gọi cấp cứu 115" icon="phone" tone="danger" height={Touch.parent} onPress={() => call('115')} />
      )}
    </Card>
  );
}

/**
 * Trạng thái báo con, nói đúng sự thật: chỉ nói "đã báo" khi máy chủ gửi được,
 * nói "đã xem" khi con đã mở, và bảo bố mẹ gọi điện khi không báo được.
 */
export function AlertStatusCard({ event, t, canCall }: { event: AskEvent; t: Titles; canCall: boolean }) {
  const steps = ladderSteps(event, t);
  if (steps.length > 0) return <Ladder steps={steps} t={t} />;
  switch (event.alert_status) {
    case 'pending':
      return (
        <Card color={Colors.surface}>
          <View style={styles.row}>
            <LoadingDots size={10} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary} style={styles.text}>
              Đang báo cho {t.child}…
            </Txt>
          </View>
        </Card>
      );
    case 'delivered':
      return (
        <Card color={Colors.primarySoft}>
          <View style={styles.row}>
            <Icon name="checkCircle" size={30} color={Colors.primary} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary} style={styles.text}>
              Đã báo cho {t.child}. {t.Parent} chờ {t.child} trả lời nhé.
            </Txt>
          </View>
        </Card>
      );
    case 'seen':
      return (
        <Card color={Colors.primarySoft}>
          <View style={styles.row}>
            <Icon name="eye" size={30} color={Colors.primary} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary} style={styles.text}>
              {childLabel(t, event.seen_by)} đã xem{event.seen_at ? ` lúc ${clock(event.seen_at)}` : ''}. {t.Parent} chờ {t.child} trả lời
              nhé.
            </Txt>
          </View>
        </Card>
      );
    case 'failed':
      return (
        <Card color={Colors.warnSoft}>
          <View style={styles.row}>
            <Icon name="warning" size={30} color={Colors.warnText} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.warnText} style={styles.text}>
              Chưa báo được cho {t.child}. {canCall ? `${t.Parent} bấm Gọi ${t.child} nhé.` : `${t.Parent} gọi điện cho ${t.child} nhé.`}
            </Txt>
          </View>
        </Card>
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
  step: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  mark: { width: 32, alignItems: 'center' },
  hollow: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: Colors.textMuted },
});

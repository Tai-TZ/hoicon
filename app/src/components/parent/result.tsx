import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { AlertStatusCard } from '@/components/parent/alert-status';
import { PrescriptionBlock } from '@/components/parent/prescription-block';
import { RiskBadge, SignalChips } from '@/components/risk-badge';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { FontSize, RiskTheme, Spacing } from '@/constants/theme';
import { useLiveEvent } from '@/hooks/use-live-event';
import { useTitles } from '@/hooks/use-titles';
import type { Titles } from '@/lib/honorific';
import { say } from '@/lib/speak';
import type { AskEvent } from '@/types/api';

function spokenText(event: AskEvent, t: Titles): string {
  // Việc cần làm đọc trước phần giải thích: đó là thứ bố mẹ cần nghe đầu tiên.
  const parts = [event.risk === 'red' ? `${t.Parent} ơi, nguy hiểm. ${event.title}` : event.title];
  if (event.actions.length) parts.push(`${t.Parent} nhớ: ${event.actions.join('. ')}`);
  parts.push(event.answer);
  if (event.alert_status === 'delivered' || event.alert_status === 'seen') parts.push(`${t.Child} đã được báo`);
  if (event.alert_status === 'failed') parts.push(`Chưa báo được cho ${t.child}, ${t.parent} gọi ${t.child} nhé`);
  return parts.join('. ');
}

export function ResultView({
  event: initial,
  onDone,
  onAskMore,
  onCall,
}: {
  event: AskEvent;
  onDone: () => void;
  onAskMore: () => void;
  /** null khi chưa có số của con. */
  onCall: (() => void) | null;
}) {
  const t = useTitles();
  // Kết quả Đỏ hoặc cần con xem: cập nhật trạng thái "đã báo", "đã xem" vài giây một lần.
  const event = useLiveEvent(initial);
  const risk = RiskTheme[event.risk];
  const isRed = event.risk === 'red';
  const urgentCall = isRed || event.alert_status === 'failed';

  // Đọc một lần khi có kết quả. Thông tin gia đình tải lại sau đó không làm đọc lại cả câu trả lời.
  const titlesAtStart = useRef(t);
  useEffect(() => {
    if (initial.risk === 'red') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    }
    say(spokenText(initial, titlesAtStart.current));
  }, [initial]);

  // Trạng thái báo con đổi trong lúc bố mẹ đang xem: rung nhẹ, và nói ngay nếu không báo được.
  const lastStatus = useRef(initial.alert_status);
  useEffect(() => {
    if (event.alert_status === lastStatus.current) return;
    lastStatus.current = event.alert_status;
    if (event.alert_status === 'seen') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } else if (event.alert_status === 'failed') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      say(`Chưa báo được cho ${t.child}. ${t.Parent} gọi ${t.child} nhé.`);
    }
  }, [event.alert_status, t.child, t.Parent]);

  return (
    <View style={styles.root}>
      <ScrollWithHint>
        <Card color={risk.soft} style={styles.mainCard}>
          <RiskBadge risk={event.risk} size={FontSize.parentBody} />
          <Txt size={30} weight="bold" color={risk.text}>
            {event.title}
          </Txt>
          {/* Việc cần làm đặt ngay dưới kết luận để không bị khuất. */}
          {event.actions.map((action) => (
            <View key={action} style={styles.action}>
              <View style={[styles.dot, { backgroundColor: risk.solid }]} />
              <Txt size={FontSize.parentLarge} weight="bold" style={styles.actionText}>
                {action}
              </Txt>
            </View>
          ))}
          <SignalChips signals={event.signals} size={FontSize.sub} />
        </Card>

        <AlertStatusCard event={event} t={t} canCall={!!onCall} />

        <Card>
          <Txt size={FontSize.parentLarge}>{event.answer}</Txt>
        </Card>

        {event.prescription && <PrescriptionBlock prescription={event.prescription} />}
      </ScrollWithHint>

      <View style={styles.buttons}>
        {onCall && (
          <BigButton
            label={`Gọi ${t.child}`}
            icon="phone"
            tone={urgentCall ? 'danger' : 'paper'}
            height={urgentCall ? 100 : 76}
            fontSize={urgentCall ? 30 : FontSize.parentBody}
            onPress={onCall}
          />
        )}
        <View style={styles.row}>
          <BigButton label="Nghe lại" icon="speaker" tone="paper" vertical height={88} fontSize={20} style={styles.third} onPress={() => say(spokenText(event, t))} />
          <BigButton label="Hỏi thêm" icon="mic" tone="coral" vertical height={88} fontSize={20} style={styles.third} onPress={onAskMore} />
          <BigButton label="Xong" icon="check" vertical height={88} fontSize={20} style={styles.third} onPress={onDone} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: Spacing.three },
  third: { flex: 1 },
  mainCard: { padding: Spacing.three, gap: Spacing.three },
  action: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 11 },
  actionText: { flex: 1 },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
});

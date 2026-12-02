import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AlertStatusCard } from '@/components/parent/alert-status';
import { AiNotice, ContentReport } from '@/components/parent/content-report';
import { HelpfulRow } from '@/components/parent/helpful-row';
import { PrescriptionBlock } from '@/components/parent/prescription-block';
import { SonAvatar } from '@/components/art/framed-avatar';
import { RiskBadge, SignalChips, Stamp } from '@/components/risk-badge';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { VoiceLabel } from '@/components/voice-label';
import { Colors, FontSize, RiskTheme, Riso, Spacing, Touch } from '@/constants/theme';
import { useFamilySettings } from '@/hooks/use-family-settings';
import { useLiveEvent } from '@/hooks/use-live-event';
import { useTitles } from '@/hooks/use-titles';
import { prettyPhone } from '@/lib/format';
import { findNote } from '@/lib/notes';
import { call, say, speak, type SpokenVoice, stopSpeaking } from '@/lib/speak';
import { eventUtterance } from '@/lib/utterances';
import type { AskEvent, Note } from '@/types/api';

const HELPFUL_AFTER_MS = 5000;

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
  const settings = useFamilySettings();
  // Kết quả Đỏ hoặc cần con xem: cập nhật trạng thái "đã báo", "đã xem" vài giây một lần.
  const event = useLiveEvent(initial);
  const risk = RiskTheme[event.risk];
  const isRed = event.risk === 'red';
  const urgentCall = isRed || event.alert_status === 'failed';
  const fromNote = event.analyzer === 'note';
  const fromFamily = event.analyzer === 'family';
  // Câu trả lời nói về một người trong danh bạ (ví dụ "số bác sĩ Hùng"): nút gọi người đó thật to.
  const contactCall = event.call;
  // Lời dặn đã trả lời câu này (để phát giọng thật con đã ghi) và giọng vừa đọc (để hiện nhãn).
  const [note, setNote] = useState<Note | null>(null);
  const [voice, setVoice] = useState<SpokenVoice | null>(null);
  // Hỏi "có giúp không" sau khi đọc xong câu trả lời, hoặc sau vài giây nếu đọc lâu.
  const [askHelpful, setAskHelpful] = useState(false);

  const read = (target: AskEvent, withNote: Note | null) =>
    speak(eventUtterance(target, t, settings, withNote), { onVoice: setVoice });

  // Đọc một lần khi có kết quả. Thông tin gia đình tải lại sau đó không làm đọc lại cả câu trả lời.
  const startRef = useRef({ t, settings });
  useEffect(() => {
    if (initial.risk === 'red') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    }
    const { t: titles, settings: family } = startRef.current;
    let cancelled = false;
    const showHelpful = () => {
      if (!cancelled) setAskHelpful(true);
    };
    const start = (found: Note | null) => {
      if (cancelled) return;
      setNote(found);
      speak(eventUtterance(initial, titles, family, found), { onVoice: setVoice, onEnd: showHelpful });
    };
    if (initial.note_id) findNote(initial.note_id).then(start);
    else speak(eventUtterance(initial, titles, family, null), { onVoice: setVoice, onEnd: showHelpful });
    const timer = setTimeout(showHelpful, HELPFUL_AFTER_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopSpeaking();
    };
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

  // Con vừa trả lời trong lúc bố mẹ đang xem: rung nhẹ (lời nhắn tới như thường, có đọc to).
  const replied = !!event.progress?.replied_at;
  const wasReplied = useRef(replied);
  useEffect(() => {
    if (replied && !wasReplied.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
    wasReplied.current = replied;
  }, [replied]);

  return (
    <View style={styles.root}>
      <ScrollWithHint>
        <Card color={risk.soft} style={styles.mainCard}>
          <View style={styles.header}>
            <SonAvatar size={72} mood={isRed ? 'listening' : 'idle'} animated={false} seed={isRed ? 19 : 7} />
            <View style={styles.labels}>
              {fromNote ? (
                <Stamp label={`Lời ${t.child} dặn`} icon="heart" color={Colors.primary} size={FontSize.parentBody} />
              ) : fromFamily ? (
                <Stamp label={`${t.Child} đã lưu`} icon="family" color={Colors.primary} size={FontSize.parentBody} />
              ) : (
                <RiskBadge risk={event.risk} size={FontSize.parentBody} />
              )}
              <VoiceLabel voice={voice} t={t} />
            </View>
          </View>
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
          {event.analyzer === 'llm' && <AiNotice t={t} />}
        </Card>

        {event.prescription && <PrescriptionBlock prescription={event.prescription} />}

        {askHelpful && <HelpfulRow event={event} t={t} />}
        <ContentReport event={event} t={t} />
      </ScrollWithHint>

      <View style={styles.buttons}>
        {contactCall && (
          <BigButton
            label={`Gọi ${contactCall.name}`}
            sub={prettyPhone(contactCall.phone)}
            icon="phone"
            height={Touch.parentMain}
            fontSize={28}
            onPress={() => call(contactCall.phone)}
          />
        )}
        {onCall && (urgentCall || !contactCall) && (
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
          <BigButton label="Nghe lại" icon="speaker" tone="paper" vertical height={88} fontSize={20} style={styles.third} onPress={() => read(event, note)} />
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
  // Thẻ kết luận viền mực như con dấu, để nổi hơn các thẻ giải thích bên dưới.
  mainCard: { padding: Spacing.three, gap: Spacing.three, borderColor: Riso.ink, borderWidth: Riso.outline },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  labels: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  action: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 11 },
  actionText: { flex: 1 },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
});

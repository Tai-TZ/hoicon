import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ClaimBox } from '@/components/child/claim-box';
import { ContentReportBox } from '@/components/child/content-report-box';
import { FeedbackBox } from '@/components/child/feedback-box';
import { Page } from '@/components/child/page';
import { ReplyBox } from '@/components/child/reply-box';
import { canReport, ReportBox } from '@/components/child/report-box';
import { EventPhoto } from '@/components/event-photo';
import { LoadingDots } from '@/components/loading';
import { RiskBadge, SignalChips } from '@/components/risk-badge';
import { Card, Chip, SmallButton, Txt } from '@/components/ui';
import { KIND_LABEL } from '@/constants/labels';
import { Colors, FontSize, RiskTheme, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, getEvent, markSeen } from '@/lib/api';
import { clock, when } from '@/lib/format';
import { askerLabel, callbackTo, titlesAbout, whichParent, type Titles } from '@/lib/honorific';
import { useSession } from '@/lib/session';
import { call } from '@/lib/speak';
import type { AskEvent } from '@/types/api';

const ANALYZER_LABEL: Record<AskEvent['analyzer'], string> = { rules: 'theo luật có sẵn', llm: 'theo AI', note: 'theo lời dặn', family: 'theo thông tin gia đình' };

/** Chi tiết một câu hỏi: ảnh, câu trả lời, dấu hiệu, trả lời bố mẹ, chấm đúng sai, báo cáo cộng đồng. */
export default function EventDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const everyone = useTitles();
  const { member: self, members } = useSession();
  const manyChildren = members.filter((m) => m.role === 'child').length > 1;
  const [event, setEvent] = useState<AskEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mở ra là đã xem: máy bố mẹ hiện "Con đã xem lúc …". Gọi "đã xem" trả luôn nội dung mới nhất.
  const load = useCallback(() => {
    markSeen(id)
      .catch(() => getEvent(id))
      .then(setEvent)
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải được tin này.')));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const retry = () => {
    setError(null);
    load();
  };

  if (!event) {
    return (
      <Page>
        <View style={styles.center}>
          {error ? (
            <>
              <Txt color={Colors.dangerText} center>
                {error}
              </Txt>
              <SmallButton label="Thử lại" icon="retry" onPress={retry} />
            </>
          ) : (
            <LoadingDots />
          )}
        </View>
      </Page>
    );
  }

  // Cả màn hình nói về người đã hỏi: bố hỏi thì mọi câu ghi "bố".
  const t = titlesAbout(everyone, event.asked_by);
  const risk = RiskTheme[event.risk];
  const callback = callbackTo(event.asked_by, t);
  const urgent = event.risk === 'red';
  const callButton = callback && <SmallButton label={`Gọi ${callback.label}`} icon="phone" tone="danger" onPress={() => call(callback.phone)} />;
  const prescription = event.prescription;

  return (
    <Page>
      <Stack.Screen options={{ title: KIND_LABEL[event.kind] ?? 'Chi tiết' }} />
      <Card color={event.risk === 'green' ? Colors.surface : risk.soft}>
        <View style={styles.head}>
          <RiskBadge risk={event.risk} />
          {event.needs_review && <Chip label={`Cần ${t.child} xem`} icon="eye" />}
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {when(event.created_at)}
          </Txt>
        </View>
        <Txt size={FontSize.heading - 6} weight="bold" color={risk.text}>
          {event.title}
        </Txt>
        {!!event.question_text && (
          <Txt color={Colors.textMuted}>
            {askerLabel(event.asked_by, t)} hỏi: “{event.question_text}”
          </Txt>
        )}
        <SignalChips signals={event.signals} />
        {/* Tin Đỏ: việc đầu tiên là gọi, không bắt con cuộn tìm nút. */}
        {urgent && callButton}
      </Card>

      {!!event.image_url && <EventPhoto event={event} height={380} fit="contain" />}
      {!!event.image_text && (
        <Card>
          <Txt size={FontSize.small} weight="bold" color={Colors.textMuted}>
            CHỮ MÁY {t.parent.toLocaleUpperCase('vi')} ĐỌC ĐƯỢC TRONG ẢNH (CÓ THỂ SAI)
          </Txt>
          <Txt numberOfLines={12}>{event.image_text}</Txt>
        </Card>
      )}

      <Card>
        <Txt size={FontSize.small} weight="bold" color={Colors.textMuted}>
          HỎI CON ĐÃ TRẢ LỜI {t.parent.toLocaleUpperCase('vi')}
        </Txt>
        <Txt>{event.answer}</Txt>
        {event.analyzer === 'llm' && (
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Câu trả lời do trợ lý AI viết, có thể sai.
          </Txt>
        )}
        {event.actions.length > 0 && (
          <View style={styles.actions}>
            {event.actions.map((action) => (
              <View key={action} style={styles.action}>
                <View style={[styles.dot, { backgroundColor: risk.solid }]} />
                <Txt weight="semibold" style={styles.flex}>
                  {action}
                </Txt>
              </View>
            ))}
          </View>
        )}
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {statusLine(event, t)}
        </Txt>
      </Card>

      {/* Nhà nhiều con: ai lo việc này. */}
      {manyChildren && (event.risk === 'red' || event.needs_review) && <ClaimBox event={event} selfId={self?.id ?? null} t={t} onChange={setEvent} />}
      <ReplyBox event={event} t={t} />
      {!urgent && callButton}

      {(event.kind === 'prescription' || prescription) && (
        <Card>
          <Txt size={FontSize.sub} weight="bold">
            Đơn thuốc
          </Txt>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {prescription
              ? `Hỏi Con đọc được ${prescription.items.length} thuốc. Kiểm tra lại tên thuốc, liều và giờ uống trước khi máy nhắc ${whichParent(t, prescription.member_id)}.`
              : `Bạn có thể tự nhập đơn từ ảnh này để máy nhắc ${t.parent} uống thuốc.`}
          </Txt>
          <SmallButton
            label={prescription ? 'Xem và sửa đơn thuốc' : 'Nhập đơn thuốc từ ảnh này'}
            icon="pill"
            tone="primary"
            onPress={() =>
              router.push(
                prescription
                  ? { pathname: '/child/prescription/[id]', params: { id: prescription.id } }
                  : { pathname: '/child/prescription/[id]', params: { id: 'new', eventId: event.id } },
              )
            }
          />
        </Card>
      )}

      <FeedbackBox event={event} onChange={setEvent} />
      <ContentReportBox event={event} onChange={setEvent} />
      {canReport(event) && <ReportBox event={event} onReported={() => setEvent({ ...event, reported: true })} />}
    </Page>
  );
}

function statusLine(event: AskEvent, t: Titles): string {
  const parts = [`Độ chắc chắn ${Math.round(event.confidence * 100)}%`, ANALYZER_LABEL[event.analyzer]];
  if (event.seen_at) parts.push(`${event.seen_by ?? t.Child} đã xem lúc ${clock(event.seen_at)}`);
  if (event.alert_status === 'failed') parts.push('Chưa gửi được thông báo');
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two },
  actions: { gap: Spacing.two },
  action: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 7 },
  flex: { flex: 1 },
});

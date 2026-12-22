import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { reportBloodPressureSymptoms } from '@/lib/api';
import { levelOf, type Measurement } from '@/lib/blood-pressure';
import type { Titles } from '@/lib/honorific';
import { call, say } from '@/lib/speak';
import type { BloodPressureLevel } from '@/types/api';

const EMERGENCY_NUMBER = '115';
const REPORT_RETRY_MS = 5000;

/** Nói số vừa đo thuộc khoảng nào và nên làm gì; không chẩn đoán, không nói gì về đổi thuốc. */
function advice(level: BloodPressureLevel, t: Titles): { title: string; body: string } {
  switch (level) {
    case 'very_high':
      return {
        title: 'Số này rất cao',
        body: `${t.Parent} ngồi nghỉ yên. ${t.Parent} có đau ngực, khó thở, đau lưng, tê yếu tay chân, nhìn mờ hay khó nói không?`,
      };
    case 'high':
      return {
        title: 'Số này hơi cao',
        body: `${t.Parent} nghỉ một lát rồi đo lại. Nhiều hôm vẫn cao thì ${t.parent} đưa sổ này cho bác sĩ xem nhé.`,
      };
    case 'low':
      return {
        title: 'Số này hơi thấp',
        body: `${t.Parent} thấy chóng mặt thì ngồi hoặc nằm nghỉ, rồi gọi cho ${t.child} nhé.`,
      };
    default:
      return { title: 'Số này trong khoảng bình thường', body: `${t.Parent} cứ đo đều, cùng một giờ mỗi ngày nhé.` };
  }
}

/** Việc cần làm sau câu hỏi dấu hiệu nguy hiểm. */
function followUp(symptoms: boolean, t: Titles): string {
  return symptoms
    ? `${t.Parent} gọi 115 ngay, rồi gọi cho ${t.child}.`
    : `${t.Parent} nghỉ thêm ít nhất 1 phút rồi đo lại. Vẫn cao thì ${t.parent} gọi cho ${t.child} để liên hệ bác sĩ hôm nay.`;
}

/** Kết quả một lần đo. Mức tính ngay trên máy, nên mất mạng vẫn hỏi dấu hiệu nguy hiểm và có nút gọi 115. */
export function PressureResult({
  measured,
  onRetry,
  onAgain,
  onDone,
}: {
  measured: Measurement;
  onRetry: () => void;
  onAgain: () => void;
  onDone: () => void;
}) {
  const t = useTitles();
  const { reading, status, entryId } = measured;
  const level = levelOf(reading);
  const urgent = level === 'very_high';
  const { title, body } = advice(level, t);
  // Chỉ hỏi khi số rất cao: null là chưa trả lời.
  const [symptoms, setSymptoms] = useState<boolean | null>(null);
  const [reported, setReported] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const phone = t.childPhone;

  useEffect(() => {
    if (urgent) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    say(`${reading.systolic} trên ${reading.diastolic}. ${title}. ${body}`);
  }, [reading.systolic, reading.diastolic, title, body, urgent]);

  // Có dấu hiệu mà lần đo chưa gửi được thì chờ, gửi được là báo con ngay.
  useEffect(() => {
    if (!symptoms || !entryId || reported) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    reportBloodPressureSymptoms(entryId)
      .then(() => setReported(true))
      .catch(() => {
        retry = setTimeout(() => setAttempt((n) => n + 1), REPORT_RETRY_MS);
      });
    return () => clearTimeout(retry);
  }, [symptoms, entryId, reported, attempt]);

  const answer = (has: boolean) => {
    setSymptoms(has);
    say(followUp(has, t));
  };

  const text = symptoms === null ? body : followUp(symptoms, t);

  return (
    <>
      <ScrollWithHint contentStyle={styles.content}>
        <View accessible accessibilityLabel={`${reading.systolic} trên ${reading.diastolic}`} style={styles.numbers}>
          <Txt size={FontSize.code} weight="bold" color={urgent ? Colors.dangerText : Colors.text} center>
            {reading.systolic}/{reading.diastolic}
          </Txt>
          {reading.pulse !== null && (
            <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
              Nhịp tim {reading.pulse}
            </Txt>
          )}
        </View>
        <Card color={urgent ? Colors.dangerSoft : level === 'normal' ? Colors.safeSoft : Colors.warnSoft}>
          <Txt size={FontSize.heading} weight="bold" color={urgent ? Colors.dangerText : level === 'normal' ? Colors.safeText : Colors.warnText}>
            {title}
          </Txt>
          <Txt size={FontSize.parentLarge} weight={urgent ? 'semibold' : 'regular'}>
            {text}
          </Txt>
        </Card>
        <SaveNote status={status} t={t} reported={reported} />
      </ScrollWithHint>

      <View style={styles.buttons}>
        {status === 'failed' && <BigButton label={`Gửi lại cho ${t.child}`} icon="retry" tone="coral" height={Touch.parent} onPress={onRetry} />}
        {urgent && symptoms === null ? (
          <View style={styles.row}>
            <BigButton label="Có" icon="warning" tone="danger" height={Touch.parentMain} fontSize={30} style={styles.flex} onPress={() => answer(true)} />
            <BigButton label="Không" height={Touch.parentMain} fontSize={30} style={styles.flex} onPress={() => answer(false)} />
          </View>
        ) : (
          <>
            {symptoms && (
              <BigButton label={`Gọi ${EMERGENCY_NUMBER}`} icon="phone" tone="danger" height={Touch.parentMain} fontSize={32} onPress={() => call(EMERGENCY_NUMBER)} />
            )}
            {level !== 'normal' && phone && (
              <BigButton label={`Gọi ${t.child}`} icon="phone" tone={symptoms ? 'paper' : 'soft'} height={Touch.parent} onPress={() => call(phone)} />
            )}
            <View style={styles.row}>
              {level !== 'normal' && !symptoms && <BigButton label="Đo lại" icon="retry" tone="paper" height={Touch.parent} style={styles.flex} onPress={onAgain} />}
              <BigButton label="Xong" icon="check" tone={level === 'normal' ? 'primary' : 'paper'} height={Touch.parent} style={styles.flex} onPress={onDone} />
            </View>
          </>
        )}
      </View>
    </>
  );
}

function SaveNote({ status, reported, t }: { status: Measurement['status']; reported: boolean; t: Titles }) {
  const text = reported
    ? `Đã báo ${t.child} là ${t.parent} không khoẻ.`
    : { sending: 'Đang ghi vào sổ…', saved: `Đã ghi vào sổ, ${t.child} xem được.`, failed: `Chưa gửi được cho ${t.child}, mạng đang trục trặc.` }[status];
  return (
    <Txt size={FontSize.sub} color={status === 'failed' ? Colors.dangerText : Colors.textMuted} center>
      {text}
    </Txt>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
  numbers: { gap: Spacing.half },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
});

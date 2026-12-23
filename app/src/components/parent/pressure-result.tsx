import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { levelOf } from '@/lib/blood-pressure';
import type { Titles } from '@/lib/honorific';
import { type PendingReading, pressureOutbox, queueSymptoms } from '@/lib/pressure-outbox';
import { call, say } from '@/lib/speak';
import type { BloodPressureLevel, BloodPressureReading } from '@/types/api';

const EMERGENCY_NUMBER = '115';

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
  requestId,
  reading,
  onAgain,
  onDone,
}: {
  requestId: string;
  reading: BloodPressureReading;
  onAgain: () => void;
  onDone: () => void;
}) {
  const t = useTitles();
  // Còn trong hàng chờ là chưa gửi xong.
  const pending = useStore(pressureOutbox).find((item) => item.requestId === requestId);
  const level = levelOf(reading);
  const urgent = level === 'very_high';
  const { title, body } = advice(level, t);
  // Chỉ hỏi khi số rất cao: null là chưa trả lời.
  const [symptoms, setSymptoms] = useState<boolean | null>(null);
  const phone = t.childPhone;

  useEffect(() => {
    if (urgent) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    say(`${reading.systolic} trên ${reading.diastolic}. ${title}. ${body}`);
  }, [reading.systolic, reading.diastolic, title, body, urgent]);

  const answer = (has: boolean) => {
    setSymptoms(has);
    if (has) void queueSymptoms(requestId, reading);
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
        <SaveNote pending={pending} symptoms={symptoms === true} t={t} />
      </ScrollWithHint>

      <View style={styles.buttons}>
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

function SaveNote({ pending, symptoms, t }: { pending: PendingReading | undefined; symptoms: boolean; t: Titles }) {
  const failed = pending?.failed ?? false;
  return (
    <Txt size={FontSize.sub} color={failed ? Colors.dangerText : Colors.textMuted} center>
      {saveNote(pending, symptoms, t)}
    </Txt>
  );
}

function saveNote(pending: PendingReading | undefined, symptoms: boolean, t: Titles): string {
  if (pending?.failed) {
    return symptoms
      ? `Mất mạng nên chưa báo được cho ${t.child}. ${t.Parent} gọi điện ngay nhé.`
      : `Đã ghi trên máy này. Có mạng máy sẽ tự gửi cho ${t.child}.`;
  }
  if (symptoms) return pending ? `Đang báo cho ${t.child}…` : `Đã báo ${t.child} là ${t.parent} không khoẻ.`;
  return pending && !pending.entryId ? 'Đang ghi vào sổ…' : `Đã ghi vào sổ, ${t.child} xem được.`;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
  numbers: { gap: Spacing.half },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
});

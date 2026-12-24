import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { confirmPrescription } from '@/lib/api';
import { spokenTime } from '@/lib/format';
import { whichParent } from '@/lib/honorific';
import { refreshReminders } from '@/lib/reminders';
import { useSession } from '@/lib/session';
import { say } from '@/lib/speak';
import type { ConfirmResult, Prescription, ScheduleItem } from '@/types/api';

type Answer = 'Đúng' | 'Không phải';

function spokenSchedule(schedule: readonly ScheduleItem[]): string {
  return schedule.map((s) => `${s.drug}, ${s.dose}, uống lúc ${s.times.map(spokenTime).join(', ')}`).join('. ');
}

/**
 * Đơn thuốc: hiện danh sách đọc được, hỏi của ai (nhà có cả bố và mẹ), hỏi lại từng chỗ chưa chắc bằng hai nút, rồi hiện lịch uống
 * và đặt lời nhắc trên máy.
 */
export function PrescriptionBlock({ prescription }: { prescription: Prescription }) {
  const t = useTitles();
  const { member: self } = useSession();
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<ConfirmResult | null>(null);
  // Nhà có cả bố và mẹ: người này hay chụp hộ đơn của người kia, nên hỏi trước khi đặt lời nhắc.
  const askOwner = prescription.status === 'pending' && t.parents.length > 1;
  const [owner, setOwner] = useState<string | null>(askOwner ? null : prescription.member_id);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const pending = prescription.status === 'pending';
  const questions = pending ? prescription.questions : [];
  const current = questions.find((q) => !(q.id in answers));
  // Đơn đã xác nhận từ trước (con đã sửa trong Tủ thuốc): hiện lịch luôn.
  const schedule: ScheduleItem[] | null = result?.schedule ?? (pending ? null : prescription.items);
  const needsChild = result?.needs_child ?? prescription.items.filter((i) => i.needs_review).map((i) => i.drug);

  const ownerKnown = !askOwner || !!owner;
  const mine = !owner || owner === self?.id;
  const whose = mine ? t.parent : whichParent(t, owner);

  const submit = (all: Record<string, Answer>) => {
    setSending(true);
    setError(null);
    confirmPrescription(prescription.id, all, askOwner ? (owner ?? undefined) : undefined)
      .then((res) => {
        setResult(res);
        say(`Lịch uống thuốc của ${whose}. ${spokenSchedule(res.schedule)}`);
        // Đặt lại lời nhắc hằng ngày theo lịch mới.
        refreshReminders(t).catch(() => undefined);
      })
      .catch(() => setError(`Chưa lưu được lịch, ${t.parent} bấm Thử lại nhé.`))
      .finally(() => setSending(false));
  };

  const chooseOwner = (id: string) => {
    setOwner(id);
    if (questions[0]) say(questions[0].text);
  };

  const answer = (questionId: string, value: Answer) => {
    const next = { ...answers, [questionId]: value };
    setAnswers(next);
    const upcoming = questions.find((q) => !(q.id in next));
    if (upcoming) say(upcoming.text);
    else submit(next);
  };

  return (
    <Card>
      <Txt size={FontSize.parentLarge} weight="bold">
        Thuốc {t.child} đọc được
      </Txt>
      {prescription.items.map((item) => (
        <View key={item.id} style={styles.drug}>
          <Txt size={FontSize.parentBody} weight="bold">
            {item.drug} {item.dose}
          </Txt>
          <Txt size={FontSize.parentBody} color={Colors.textMuted}>
            {[item.times.join(', '), item.note].filter(Boolean).join(' · ')}
          </Txt>
        </View>
      ))}

      {!schedule && askOwner && !owner && (
        <View style={styles.block}>
          <Txt size={FontSize.parentLarge} weight="bold" color={Colors.primary}>
            Đơn thuốc này của ai?
          </Txt>
          {t.parents.map((p) => (
            <BigButton
              key={p.id}
              label={`Của ${whichParent(t, p.id)}`}
              tone={p.id === self?.id ? 'primary' : 'paper'}
              height={Touch.parentMain}
              fontSize={28}
              onPress={() => chooseOwner(p.id)}
            />
          ))}
        </View>
      )}
      {!schedule && ownerKnown && current && (
        <View style={styles.block}>
          <Txt size={FontSize.parentLarge} weight="bold" color={Colors.primary}>
            {current.text}
          </Txt>
          <View style={styles.row}>
            <BigButton label="Đúng" height={Touch.parentMain} fontSize={28} style={styles.half} onPress={() => answer(current.id, 'Đúng')} />
            <BigButton
              label="Không phải"
              tone="paper"
              height={Touch.parentMain}
              fontSize={24}
              style={styles.half}
              onPress={() => answer(current.id, 'Không phải')}
            />
          </View>
        </View>
      )}
      {!schedule && ownerKnown && !current && !sending && !error && (
        <BigButton label="Lập lịch uống" icon="clock" height={84} onPress={() => submit(answers)} />
      )}
      {sending && (
        <Txt size={FontSize.parentBody} color={Colors.textMuted}>
          {t.Child} đang lập lịch uống…
        </Txt>
      )}
      {error && (
        <View style={styles.block}>
          <Txt size={FontSize.parentBody} color={Colors.dangerText}>
            {error}
          </Txt>
          <BigButton label="Thử lại" icon="retry" tone="paper" height={Touch.parent} onPress={() => submit(answers)} />
        </View>
      )}

      {schedule && (
        <View style={styles.block}>
          <Txt size={FontSize.parentLarge} weight="bold" color={Colors.primary}>
            Lịch uống thuốc
          </Txt>
          {schedule.map((item, index) => (
            <Txt key={`${item.drug}-${index}`} size={FontSize.parentBody} weight="semibold">
              {item.times.join(', ')}: {item.drug} {item.dose}
            </Txt>
          ))}
          {needsChild.length > 0 && (
            <Txt size={FontSize.parentBody} color={Colors.warnText}>
              Mấy chỗ này {t.parent} để {t.child} xem giúp nhé: {needsChild.join('; ')}
            </Txt>
          )}
          <Txt size={FontSize.sub} color={Colors.textMuted}>
            {mine ? `Đến giờ, máy sẽ nhắc ${t.parent} uống thuốc.` : `Đến giờ, máy của ${whose} sẽ nhắc. Máy này không nhắc đơn này.`}
          </Txt>
        </View>
      )}
      {/* Câu nhắc cố định: app không thay bác sĩ. */}
      <Txt size={FontSize.sub} color={Colors.textMuted}>
        Có gì chưa rõ, {t.parent} hỏi bác sĩ hoặc dược sĩ nhé.
      </Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  drug: { gap: Spacing.half },
  block: { gap: Spacing.three, marginTop: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three },
  half: { flex: 1 },
});

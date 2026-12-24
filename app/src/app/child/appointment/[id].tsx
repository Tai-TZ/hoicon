import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateTimeField } from '@/components/child/date-time-field';
import { Page } from '@/components/child/page';
import { Field, OptionGroup } from '@/components/form';
import { BigButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTitles } from '@/hooks/use-titles';
import { createAppointment, deleteAppointment, errorMessage, updateAppointment } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { appointmentStore, syncAppointments } from '@/lib/family-info';
import { isoWithOffset } from '@/lib/format';
import { whichParent } from '@/lib/honorific';
import { DEFAULT_REMINDERS, MAX_REMINDERS, REMINDER_OPTIONS, reminderLabel } from '@/lib/reminder-options';
import type { AppointmentInput } from '@/types/api';

const CHILD_WINDOW_DAYS = 366;

/** Mặc định: 8 giờ sáng ngày mai. */
function tomorrowMorning(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 8, 0);
}

/** Thêm (id = "new") hoặc sửa một lịch hẹn của bố mẹ; xoá. */
export default function AppointmentEditor() {
  const router = useRouter();
  const t = useTitles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const existing = isNew ? null : (appointmentStore.get()?.find((a) => a.id === id) ?? null);
  const [memberId, setMemberId] = useState<string | null>(existing?.member_id ?? t.parents[0]?.id ?? null);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [place, setPlace] = useState(existing?.place ?? '');
  const [startsAt, setStartsAt] = useState<Date>(() => (existing ? new Date(existing.starts_at) : tomorrowMorning()));
  const [note, setNote] = useState(existing?.note ?? '');
  const [reminders, setReminders] = useState<number[]>(existing?.reminders ?? DEFAULT_REMINDERS);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const now = useNow();
  const whose = whichParent(t, memberId);
  const titleError = title.trim() ? null : 'Nhập việc cần làm, ví dụ “Tái khám tim”.';

  const toggleReminder = (minutes: number) =>
    setReminders((list) =>
      list.includes(minutes) ? list.filter((m) => m !== minutes) : list.length < MAX_REMINDERS ? [...list, minutes].sort((a, b) => b - a) : list,
    );

  const save = () => {
    setShowErrors(true);
    setError(null);
    if (titleError || busy) return;
    const input: AppointmentInput = {
      member_id: memberId,
      title: title.trim(),
      place: place.trim(),
      starts_at: isoWithOffset(startsAt),
      note: note.trim(),
      reminders,
    };
    setBusy(true);
    (isNew ? createAppointment(input) : updateAppointment(id, input))
      .then(() => syncAppointments(CHILD_WINDOW_DAYS))
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Xoá lịch hẹn này?',
      message: `Máy của ${whose} sẽ thôi nhắc lịch này.`,
      confirmLabel: 'Xoá',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    deleteAppointment(id)
      .then(() => syncAppointments(CHILD_WINDOW_DAYS))
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa xoá được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (!isNew && !existing) {
    return (
      <Page>
        <Txt color={Colors.textMuted}>Không tìm thấy lịch hẹn này. Có thể đã bị xoá.</Txt>
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: isNew ? 'Thêm lịch hẹn' : 'Sửa lịch hẹn' }} />
      {t.parents.length > 1 && memberId && (
        <OptionGroup
          label="Lịch của ai"
          options={t.parents.map((p) => p.id)}
          value={memberId}
          onChange={setMemberId}
          format={(pid) => t.parents.find((p) => p.id === pid)?.display_name ?? pid}
        />
      )}
      <Field label="Việc gì" value={title} onChangeText={setTitle} placeholder="Ví dụ: Tái khám tim" maxLength={120} error={showErrors ? titleError : null} />
      <DateTimeField label="Ngày giờ" value={startsAt} onChange={setStartsAt} />
      {startsAt.getTime() < now && (
        <Txt size={FontSize.small} color={Colors.warnText}>
          Giờ này đã qua, máy sẽ không nhắc nữa.
        </Txt>
      )}
      <Field label="Ở đâu" value={place} onChangeText={setPlace} placeholder="Ví dụ: BV Bạch Mai, khoa Tim mạch" maxLength={200} />
      <Field label="Ghi chú" value={note} onChangeText={setNote} placeholder="Ví dụ: Nhịn ăn sáng, mang sổ khám" maxLength={300} multiline />

      <View style={styles.field}>
        <Txt weight="semibold">Nhắc {whose} trước (tối đa {MAX_REMINDERS} lần)</Txt>
        <View style={styles.options}>
          {REMINDER_OPTIONS.map((minutes) => {
            const active = reminders.includes(minutes);
            return (
              <Pressable
                key={minutes}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                disabled={!active && reminders.length >= MAX_REMINDERS}
                onPress={() => toggleReminder(minutes)}
                style={[styles.option, active && styles.optionActive, !active && reminders.length >= MAX_REMINDERS && styles.disabled]}>
                <Txt size={FontSize.small} weight="bold" color={active ? Colors.white : Colors.text}>
                  {reminderLabel(minutes)}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton label={busy ? 'Đang lưu…' : 'Lưu lịch hẹn'} icon="check" height={Touch.child + 4} fontSize={FontSize.sub} disabled={busy} onPress={save} />
      {!isNew && (
        <View style={styles.remove}>
          <TextLink label="Xoá lịch hẹn này" color={Colors.dangerText} center onPress={() => void remove()} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + Spacing.half },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: {
    minHeight: Touch.min - 4,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  optionActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  disabled: { opacity: 0.45 },
  remove: { alignItems: 'center', marginTop: Spacing.two },
});

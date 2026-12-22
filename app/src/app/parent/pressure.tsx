import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Keypad } from '@/components/onboarding/keypad';
import { PressureResult } from '@/components/parent/pressure-result';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { useBackHome } from '@/hooks/use-back-home';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { addBloodPressure } from '@/lib/api';
import { bloodPressureStore, inRange, isComplete, type Measurement, type ReadingField, syncBloodPressures } from '@/lib/blood-pressure';
import { clock, dayLabel } from '@/lib/format';
import { say } from '@/lib/speak';
import { uuid } from '@/lib/uuid';
import type { BloodPressureReading } from '@/types/api';

type Digits = Record<ReadingField, string>;

const EMPTY: Digits = { systolic: '', diastolic: '', pulse: '' };
const FIELDS: readonly { key: ReadingField; label: string; ask: string }[] = [
  { key: 'systolic', label: 'Số trên', ask: 'bấm số trên cùng, là số lớn nhất' },
  { key: 'diastolic', label: 'Số dưới', ask: 'bấm số ở giữa' },
  { key: 'pulse', label: 'Nhịp tim', ask: 'bấm nhịp tim. Máy không hiện nhịp tim thì bấm Xong' },
];
// Theo hướng dẫn đo tại nhà của Hiệp hội Tim mạch Hoa Kỳ (heart.org).
const HOW_TO =
  'ngồi nghỉ yên năm phút trước khi đo. Nửa tiếng trước đó không hút thuốc, không uống cà phê. ' +
  'Lưng tựa ghế, tay đặt trên bàn ngang ngực. Quấn băng lên bắp tay trần, ngồi yên và không nói chuyện khi máy đang đo';

/** Sổ huyết áp trên máy bố mẹ: bấm số vừa đo bằng phím to, máy đọc kết quả và gửi cho con. */
export default function ParentPressureScreen() {
  const t = useTitles();
  const back = useBackHome();
  const { height } = useWindowDimensions();
  const entries = useStore(bloodPressureStore);
  const [digits, setDigits] = useState<Digits>(EMPTY);
  const [active, setActive] = useState<ReadingField>('systolic');
  const [problem, setProblem] = useState<string | null>(null);
  const [measured, setMeasured] = useState<Measurement | null>(null);

  useEffect(() => {
    bloodPressureStore.load();
    syncBloodPressures().catch(() => undefined);
  }, []);

  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    say(`${t.Parent} đo xong rồi thì ${FIELDS[0].ask} nhé.`);
  }, [t.Parent]);

  const focus = (field: ReadingField) => {
    setActive(field);
    say(`${t.Parent} ${FIELDS.find((f) => f.key === field)?.ask}.`);
  };

  const press = (digit: string) => {
    const current = digits[active];
    if (current.length >= 3 || (current === '' && digit === '0')) return;
    const value = current + digit;
    setDigits({ ...digits, [active]: value });
    setProblem(null);
    if (!isComplete(active, value)) return;
    if (active === 'systolic') focus('diastolic');
    else if (active === 'diastolic') focus('pulse');
  };

  const erase = () => {
    // Ô đang trống thì xoá lùi về ô trước, như xoá trên máy tính tay.
    const index = FIELDS.findIndex((f) => f.key === active);
    const field = digits[active] === '' && index > 0 ? FIELDS[index - 1].key : active;
    setActive(field);
    setDigits({ ...digits, [field]: digits[field].slice(0, -1) });
    setProblem(null);
  };

  const send = (reading: BloodPressureReading, requestId: string) => {
    setMeasured({ reading, requestId, entryId: null, status: 'sending' });
    addBloodPressure(reading, requestId)
      .then((entry) => {
        setMeasured((m) => (m?.requestId === requestId ? { ...m, entryId: entry.id, status: 'saved' } : m));
        bloodPressureStore.set([entry, ...(bloodPressureStore.get() ?? []).filter((e) => e.id !== entry.id)]);
      })
      .catch(() => setMeasured((m) => (m?.requestId === requestId ? { ...m, status: 'failed' } : m)));
  };

  const submit = () => {
    const wrong = FIELDS.find((f) => !(f.key === 'pulse' && digits.pulse === '') && !inRange(f.key, digits[f.key]));
    const upsideDown = !wrong && Number(digits.systolic) <= Number(digits.diastolic);
    if (wrong || upsideDown) {
      const text = wrong ? `${wrong.label} chưa đúng, ${t.parent} xem lại trên máy đo nhé.` : `Số trên phải lớn hơn số dưới, ${t.parent} xem lại nhé.`;
      setProblem(text);
      setActive(wrong?.key ?? 'systolic');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      say(text);
      return;
    }
    send(
      { systolic: Number(digits.systolic), diastolic: Number(digits.diastolic), pulse: digits.pulse ? Number(digits.pulse) : null },
      uuid(),
    );
  };

  const measureAgain = () => {
    setMeasured(null);
    setDigits(EMPTY);
    focus('systolic');
  };

  if (measured) {
    return (
      <SafeAreaView style={styles.screen}>
        <PressureResult
          measured={measured}
          onRetry={() => send(measured.reading, measured.requestId)}
          onAgain={measureAgain}
          onDone={back}
        />
      </SafeAreaView>
    );
  }

  const last = entries?.[0];
  const ready = digits.systolic !== '' && digits.diastolic !== '';
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollWithHint contentStyle={styles.form}>
        <Txt size={FontSize.title} weight="bold">
          Huyết áp
        </Txt>
        <View style={styles.fields}>
          {FIELDS.map((field) => (
            <Pressable
              key={field.key}
              accessibilityRole="button"
              accessibilityLabel={`${field.label}: ${digits[field.key] || 'chưa có'}`}
              accessibilityState={{ selected: active === field.key }}
              onPress={() => focus(field.key)}
              style={[styles.field, active === field.key && styles.fieldActive]}>
              <Txt size={FontSize.sub} weight="semibold" color={active === field.key ? Colors.primary : Colors.textMuted} numberOfLines={1} adjustsFontSizeToFit>
                {field.label}
              </Txt>
              <Txt size={FontSize.title} weight="bold" numberOfLines={1} adjustsFontSizeToFit>
                {digits[field.key] || ' '}
              </Txt>
            </Pressable>
          ))}
        </View>
        <Txt size={FontSize.sub} color={problem ? Colors.dangerText : Colors.textMuted} weight={problem ? 'bold' : 'regular'}>
          {problem ??
            (last
              ? `Lần trước: ${last.reading.systolic}/${last.reading.diastolic}, ${dayLabel(last.measured_at).toLocaleLowerCase('vi')} lúc ${clock(last.measured_at)}`
              : `${t.Parent} nhìn máy đo rồi bấm số vào đây.`)}
        </Txt>
        <Keypad onDigit={press} onBackspace={erase} keyHeight={height < 760 ? 56 : 68} />
        <TextLink label="Nghe cách đo cho đúng" size={FontSize.sub} center onPress={() => say(`${t.Parent} ${HOW_TO}.`)} />
      </ScrollWithHint>
      <View style={styles.row}>
        <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} style={styles.flex} onPress={back} />
        <BigButton label="Xong" icon="check" height={Touch.parent} style={styles.flex} disabled={!ready} onPress={submit} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  form: { paddingBottom: Spacing.two, paddingRight: 0 },
  fields: { flexDirection: 'row', gap: Spacing.two },
  field: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
    borderRadius: Radius.field,
    borderWidth: 3,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  fieldActive: { borderColor: Colors.primary },
  row: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
});

import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { clock, fullDate, longDate } from '@/lib/format';

type Part = 'date' | 'time';

/** Gộp phần ngày hoặc phần giờ vừa chọn vào thời điểm đang có. */
function merge(current: Date, picked: Date, part: Part): Date {
  return part === 'date'
    ? new Date(picked.getFullYear(), picked.getMonth(), picked.getDate(), current.getHours(), current.getMinutes())
    : new Date(current.getFullYear(), current.getMonth(), current.getDate(), picked.getHours(), picked.getMinutes());
}

/**
 * Chọn ngày và giờ bằng bộ chọn có sẵn của hệ điều hành (@expo/ui, không thêm thư viện):
 * iPhone hiện hai ô gọn bấm là mở lịch/đồng hồ; Android mở hộp chọn khi bấm nút.
 */
export function DateTimeField({ label, value, onChange }: { label: string; value: Date; onChange: (value: Date) => void }) {
  const [open, setOpen] = useState<Part | null>(null);
  const iso = value.toISOString();
  const summary = `${longDate(iso)} lúc ${clock(iso)}`;

  return (
    <View style={styles.field}>
      <Txt weight="semibold">{label}</Txt>
      {Platform.OS === 'ios' ? (
        <View style={styles.row}>
          {(['date', 'time'] as const).map((part) => (
            <DateTimePicker
              key={part}
              value={value}
              mode={part}
              display="compact"
              locale="vi_VN"
              accentColor={Colors.primary}
              onValueChange={(_, picked) => onChange(merge(value, picked, part))}
            />
          ))}
        </View>
      ) : (
        <View style={styles.row}>
          <SmallButton label={fullDate(iso)} icon="calendar" style={styles.flex} onPress={() => setOpen('date')} />
          <SmallButton label={clock(iso)} icon="clock" style={styles.flex} onPress={() => setOpen('time')} />
          {open && (
            <DateTimePicker
              value={value}
              mode={open}
              presentation="dialog"
              is24Hour
              accentColor={Colors.primary}
              positiveButton={{ label: 'Chọn' }}
              negativeButton={{ label: 'Thôi' }}
              onValueChange={(_, picked) => {
                setOpen(null);
                onChange(merge(value, picked, open));
              }}
              onDismiss={() => setOpen(null)}
            />
          )}
        </View>
      )}
      <Txt size={FontSize.small} color={Colors.textMuted}>
        {summary}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + Spacing.half },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

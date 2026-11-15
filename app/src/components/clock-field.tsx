import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';

const pad = (n: number) => String(n).padStart(2, '0');

function toDate(hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0);
}

/**
 * Chọn một giờ trong ngày ("HH:MM") bằng bộ chọn giờ của hệ điều hành (@expo/ui):
 * iPhone hiện ô gọn bấm là mở đồng hồ; Android mở hộp chọn khi bấm nút.
 */
export function ClockField({
  label,
  value,
  hint,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  hint?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const date = toDate(value);
  const pick = (picked: Date) => onChange(`${pad(picked.getHours())}:${pad(picked.getMinutes())}`);

  return (
    <View style={styles.field}>
      <View style={styles.row}>
        <Txt weight="semibold" style={styles.flex}>
          {label}
        </Txt>
        {Platform.OS === 'ios' ? (
          <DateTimePicker
            value={date}
            mode="time"
            display="compact"
            locale="vi_VN"
            accentColor={Colors.primary}
            disabled={disabled}
            onValueChange={(_, picked) => pick(picked)}
          />
        ) : (
          <SmallButton label={value} icon="clock" disabled={disabled} onPress={() => setOpen(true)} />
        )}
      </View>
      {open && Platform.OS !== 'ios' && (
        <DateTimePicker
          value={date}
          mode="time"
          presentation="dialog"
          is24Hour
          accentColor={Colors.primary}
          positiveButton={{ label: 'Chọn' }}
          negativeButton={{ label: 'Thôi' }}
          onValueChange={(_, picked) => {
            setOpen(false);
            pick(picked);
          }}
          onDismiss={() => setOpen(false)}
        />
      )}
      {!!hint && (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {hint}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';

/** Sáu ô hiện các số đã bấm; ô đang chờ có viền đậm. */
export function CodeBoxes({ value, length = 6, error }: { value: string; length?: number; error?: boolean }) {
  return (
    <View style={styles.boxes} accessible accessibilityLabel={`Đã nhập ${value.length} trên ${length} số`}>
      {Array.from({ length }, (_, index) => {
        const digit = value[index];
        const active = index === value.length;
        return (
          <View key={index} style={[styles.box, active && styles.boxActive, error && styles.boxError]}>
            <Txt size={FontSize.title} weight="bold">
              {digit ?? ''}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

/** Bàn phím số to cho người lớn tuổi: không cần bàn phím của máy, không cần kéo. */
export function Keypad({
  onDigit,
  onBackspace,
  disabled,
  keyHeight = Touch.parent,
}: {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  disabled?: boolean;
  keyHeight?: number;
}) {
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((digit) => (
            <Key key={digit} label={digit} height={keyHeight} disabled={disabled} onPress={() => onDigit(digit)} />
          ))}
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.spacer} />
        <Key label="0" height={keyHeight} disabled={disabled} onPress={() => onDigit('0')} />
        <Key label="Xoá" icon height={keyHeight} disabled={disabled} onPress={onBackspace} />
      </View>
    </View>
  );
}

function Key({
  label,
  icon,
  height,
  disabled,
  onPress,
}: {
  label: string;
  icon?: boolean;
  height: number;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [styles.key, { height }, icon && styles.keyPaper, pressed && styles.pressed, disabled && styles.disabled]}>
      {icon ? (
        <Icon name="backspace" size={34} color={Colors.text} />
      ) : (
        <Txt size={FontSize.title} weight="bold" color={Colors.primary}>
          {label}
        </Txt>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two },
  box: {
    flex: 1,
    maxWidth: 56,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.field,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  boxActive: { borderColor: Colors.primary, borderWidth: 3 },
  boxError: { borderColor: Colors.danger },
  pad: { gap: Spacing.two + Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.two + Spacing.one },
  key: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.card,
    backgroundColor: Colors.primarySoft,
  },
  keyPaper: { backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.line },
  spacer: { flex: 1 },
  pressed: { transform: [{ scale: 0.96 }], opacity: 0.85 },
  disabled: { opacity: 0.45 },
});

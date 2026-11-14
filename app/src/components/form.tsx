import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import { Colors, Fonts, FontSize, Radius, Spacing, Touch } from '@/constants/theme';

/** Ô nhập có nhãn, dòng gợi ý và dòng lỗi. */
export function Field({
  label,
  hint,
  error,
  size = FontSize.sub,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null; size?: number }) {
  return (
    <View style={styles.field}>
      <Txt weight="semibold">{label}</Txt>
      <TextInput
        placeholderTextColor={Colors.hint}
        maxFontSizeMultiplier={1.15}
        accessibilityLabel={label}
        {...input}
        style={[styles.input, { fontSize: size }, !!error && styles.inputError, input.multiline && styles.multiline, input.style]}
      />
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {!error && !!hint && (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {hint}
        </Txt>
      )}
    </View>
  );
}

/** Chọn một trong vài lựa chọn ngắn, hiện thành hàng nút tròn. */
export function OptionGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  format = (option) => option,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  format?: (option: T) => string;
}) {
  return (
    <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Txt weight="semibold">{label}</Txt>
      <View style={styles.options}>
        {options.map((option) => {
          const active = option === value;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => {
                Haptics.selectionAsync().catch(() => undefined);
                onChange(option);
              }}
              style={({ pressed }) => [styles.option, active && styles.optionActive, pressed && styles.pressed]}>
              <Txt weight="bold" color={active ? Colors.white : Colors.text}>
                {format(option)}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Ô đánh dấu đồng ý; phần chữ có thể kèm đường link riêng (truyền qua `children`). */
export function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <View style={styles.checkRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        hitSlop={Spacing.two}
        onPress={() => {
          Haptics.selectionAsync().catch(() => undefined);
          onChange(!checked);
        }}
        style={[styles.box, checked && styles.boxChecked]}>
        {checked && <Icon name="check" size={18} color={Colors.white} />}
      </Pressable>
      <View style={styles.checkText}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + Spacing.half },
  input: {
    minHeight: Touch.child,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.field,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
    fontFamily: Fonts.semibold,
    color: Colors.text,
  },
  inputError: { borderColor: Colors.danger },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: {
    minHeight: Touch.min,
    minWidth: 64,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  optionActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  pressed: { opacity: 0.85 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  box: {
    width: 28,
    height: 28,
    marginTop: Spacing.half,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: Colors.text,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  checkText: { flex: 1 },
});

import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, type TextInputProps, View } from 'react-native';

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
export function CheckRow({
  label,
  checked,
  onChange,
  children,
}: {
  /** Trình đọc màn hình đọc câu này cho ô đánh dấu. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.checkRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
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

/** Bật/tắt một tuỳ chọn, kèm dòng giải thích bằng lời thường. */
export function SwitchRow({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={[styles.switchRow, disabled && styles.disabled]}>
      <View style={styles.checkText}>
        <Txt weight="semibold">{label}</Txt>
        {!!hint && (
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {hint}
          </Txt>
        )}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          Haptics.selectionAsync().catch(() => undefined);
          onChange(next);
        }}
        trackColor={{ false: Colors.line, true: Colors.primary }}
        thumbColor={Colors.white}
        ios_backgroundColor={Colors.line}
      />
    </View>
  );
}

/** Tăng giảm một số trong khoảng cho trước bằng hai nút to (không cần kéo thanh trượt). */
export function Stepper({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const round = (n: number) => Math.round(n * 100) / 100;
  const change = (delta: number) => {
    const next = round(Math.min(max, Math.max(min, value + delta)));
    if (next === value) return;
    Haptics.selectionAsync().catch(() => undefined);
    onChange(next);
  };
  return (
    <View style={styles.field}>
      <Txt weight="semibold">{label}</Txt>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chậm hơn"
          disabled={value <= min}
          onPress={() => change(-step)}
          style={[styles.stepButton, value <= min && styles.disabled]}>
          <Txt size={FontSize.heading} weight="bold" color={Colors.primary}>
            −
          </Txt>
        </Pressable>
        <Txt weight="bold" center style={styles.stepValue} accessibilityLiveRegion="polite">
          {valueLabel}
        </Txt>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nhanh hơn"
          disabled={value >= max}
          onPress={() => change(step)}
          style={[styles.stepButton, value >= max && styles.disabled]}>
          <Txt size={FontSize.heading} weight="bold" color={Colors.primary}>
            +
          </Txt>
        </Pressable>
      </View>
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
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  disabled: { opacity: 0.45 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepButton: {
    width: Touch.child,
    height: Touch.child,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  stepValue: { flex: 1 },
});

import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { createContext, type ReactNode, useContext, useRef } from 'react';
import { type ColorValue, Pressable, StyleSheet, Text, type TextProps, View, type ViewStyle } from 'react-native';

import { type IconName, Icons } from '@/constants/icons';
import { Colors, Fonts, FontSize, frame, Radius, Spacing, Touch } from '@/constants/theme';

type Weight = keyof typeof Fonts;

/** Hệ số cỡ chữ do người con chọn cho máy bố mẹ (`family.settings.text_scale`); máy con giữ 1. */
const TextScaleContext = createContext(1);
export const TextScaleProvider = TextScaleContext.Provider;

export function useTextScale(): number {
  return useContext(TextScaleContext);
}

export function Txt({
  size = FontSize.body,
  weight = 'regular',
  color = Colors.text,
  center,
  style,
  ...rest
}: TextProps & { size?: number; weight?: Weight; color?: string; center?: boolean }) {
  const scaled = size * useTextScale();
  return (
    <Text
      // Máy người lớn tuổi hay đặt cỡ chữ hệ thống rất to; chữ trong app đã to sẵn nên chỉ cho phóng thêm chút.
      maxFontSizeMultiplier={1.15}
      style={[
        { fontFamily: Fonts[weight], fontSize: scaled, lineHeight: Math.round(scaled * 1.35), color },
        center && styles.center,
        style,
      ]}
      {...rest}
    />
  );
}

export function Icon({ name, size = 22, color = Colors.text }: { name: IconName; size?: number; color?: ColorValue }) {
  // Hình trang trí: không giấu thì trình đọc màn hình đọc tên hình bằng tiếng Anh ("Forward") sau chữ của nút.
  return (
    <SymbolView name={Icons[name]} size={size} tintColor={color} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
  );
}

type Tone = 'primary' | 'danger' | 'paper' | 'coral' | 'soft';
// Nút bo tròn hẳn, màu phẳng, không viền đen và không bóng (theo bản mẫu đã chốt).
const TONES: Record<Tone, { bg: string; fg: string; border: string }> = {
  primary: { bg: Colors.primary, fg: Colors.white, border: Colors.primary },
  danger: { bg: Colors.danger, fg: Colors.white, border: Colors.danger },
  paper: { bg: Colors.surface, fg: Colors.text, border: Colors.line },
  coral: { bg: Colors.coral, fg: Colors.text, border: Colors.coral },
  soft: { bg: Colors.primarySoft, fg: Colors.primary, border: Colors.primarySoft },
};

// Người run tay hay chạm hai lần liền nhau: bỏ qua lần chạm thứ hai trong khoảng này.
const DOUBLE_TAP_GUARD_MS = 700;

/** Bỏ lần chạm thứ hai nếu tới quá sát lần trước; rung nhẹ để biết máy đã nhận. */
export function useGuardedPress(onPress: () => void): () => void {
  const lastPress = useRef(0);
  return () => {
    const now = Date.now();
    if (now - lastPress.current < DOUBLE_TAP_GUARD_MS) return;
    lastPress.current = now;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    onPress();
  };
}

export function BigButton({
  label,
  sub,
  icon,
  onPress,
  tone = 'primary',
  height = 72,
  fontSize = FontSize.parentBody,
  disabled,
  vertical,
  style,
}: {
  label: string;
  /** Dòng giải thích nhỏ dưới nhãn. */
  sub?: string;
  icon?: IconName;
  onPress: () => void;
  tone?: Tone;
  height?: number;
  fontSize?: number;
  disabled?: boolean;
  /** Biểu tượng nằm trên, chữ nằm dưới (cho hàng nhiều nút hẹp). */
  vertical?: boolean;
  style?: ViewStyle;
}) {
  const t = TONES[tone];
  const press = useGuardedPress(onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        styles.button,
        vertical && styles.vertical,
        { backgroundColor: t.bg, borderColor: t.border, minHeight: height },
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}>
      {icon && <Icon name={icon} size={Math.round(fontSize * 1.3)} color={t.fg} />}
      <View style={styles.buttonText}>
        <Txt size={fontSize} weight="bold" color={t.fg} center={vertical || !sub} numberOfLines={sub ? 2 : 1} adjustsFontSizeToFit={!sub} minimumFontScale={0.75}>
          {label}
        </Txt>
        {!!sub && (
          <Txt size={FontSize.sub} weight="semibold" color={t.fg} style={styles.sub}>
            {sub}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}

/** Nút nhỏ gọn cho máy con: một dòng, cao vừa ngón tay. */
export function SmallButton({
  label,
  icon,
  onPress,
  tone = 'paper',
  disabled,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  tone?: Tone;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <BigButton label={label} icon={icon} onPress={onPress} tone={tone} disabled={disabled} height={Touch.min} fontSize={FontSize.body} style={style} />
  );
}

/** Dòng chữ bấm được, dùng cho lối phụ ít khi cần (quyền riêng tư, rời gia đình). */
export function TextLink({
  label,
  onPress,
  color = Colors.primary,
  size = FontSize.body,
  center,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
  center?: boolean;
}) {
  const press = useGuardedPress(onPress);
  return (
    <Pressable accessibilityRole="link" onPress={press} hitSlop={Spacing.two} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Txt size={size} weight="semibold" color={color} center={center} style={styles.underline}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function Card({ children, color = Colors.surface, style }: { children: ReactNode; color?: string; style?: ViewStyle }) {
  return <View style={[frame, styles.card, { backgroundColor: color }, style]}>{children}</View>;
}

/** Nhãn nhỏ bo tròn: dấu hiệu lừa đảo, trạng thái. */
export function Chip({
  label,
  color = Colors.text,
  bg = Colors.surface,
  border = Colors.line,
  size = FontSize.small,
  icon,
}: {
  label: string;
  color?: string;
  bg?: string;
  border?: string;
  size?: number;
  icon?: IconName;
}) {
  return (
    <View style={[styles.chip, { backgroundColor: bg, borderColor: border }]}>
      {icon && <Icon name={icon} size={Math.round(size * 1.1)} color={color} />}
      <Txt size={size} weight="semibold" color={color}>
        {label}
      </Txt>
    </View>
  );
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt size={FontSize.sub} weight="bold" style={styles.sectionText}>
        {children}
      </Txt>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  button: {
    borderRadius: Radius.button,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  vertical: { flexDirection: 'column', gap: Spacing.one, paddingHorizontal: Spacing.two, borderRadius: Radius.card },
  buttonText: { flexShrink: 1 },
  sub: { opacity: 0.92 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
  disabled: { opacity: 0.45 },
  card: { padding: Spacing.three, gap: Spacing.two },
  link: { minHeight: Touch.min, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.two + Spacing.one,
    paddingVertical: Spacing.one,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
  },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, marginTop: Spacing.two },
  sectionText: { flex: 1 },
});

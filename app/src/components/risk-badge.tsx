import { StyleSheet, View } from 'react-native';

import { Chip, Icon, Txt } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Colors, FontSize, Radius, RiskTheme, Riso, Spacing } from '@/constants/theme';
import type { Risk } from '@/types/api';

/**
 * Nhãn đóng như con dấu in riso: viên thuốc màu đặc, nghiêng nhẹ, một lớp cùng màu in lệch phía sau.
 * Chữ trắng trên màu đặc (không dùng trên cam san hô).
 */
export function Stamp({ label, color, icon, size = FontSize.small }: { label: string; color: string; icon?: IconName; size?: number }) {
  return (
    <View style={styles.stamp}>
      <View style={[styles.pill, styles.under, { backgroundColor: color }]} />
      <View style={[styles.pill, styles.face, { backgroundColor: color }]}>
        {icon && <Icon name={icon} size={Math.round(size * 1.05)} color={Colors.white} />}
        <Txt size={size} weight="bold" color={Colors.white}>
          {label}
        </Txt>
      </View>
    </View>
  );
}

/** Mức nguy hiểm Đỏ/Vàng/Xanh, đóng dấu. */
export function RiskBadge({ risk, size = FontSize.small }: { risk: Risk; size?: number }) {
  const theme = RiskTheme[risk];
  return <Stamp label={theme.label} color={theme.solid} icon={risk === 'red' ? 'warning' : undefined} size={size} />;
}

/** Các dấu hiệu lừa đảo tìm thấy, mỗi dấu hiệu một nhãn. */
export function SignalChips({ signals, size = FontSize.small }: { signals: readonly string[]; size?: number }) {
  if (!signals.length) return null;
  return (
    <View style={styles.signals}>
      {signals.map((signal) => (
        <Chip key={signal} label={signal} size={size} color={Colors.dangerText} bg={Colors.surface} border={Colors.dangerSoft} icon="warning" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: { alignSelf: 'flex-start', transform: [{ rotate: Riso.stampTilt }] },
  pill: { borderRadius: Radius.pill },
  under: {
    ...StyleSheet.absoluteFill,
    opacity: Riso.stampUnder,
    transform: [{ translateX: Riso.stampOffset }, { translateY: Riso.stampOffset }],
  },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  signals: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});

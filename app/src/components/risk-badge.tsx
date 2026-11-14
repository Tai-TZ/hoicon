import { StyleSheet, View } from 'react-native';

import { Chip, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, RiskTheme, Spacing } from '@/constants/theme';
import type { Risk } from '@/types/api';

/** Nhãn mức nguy hiểm, nền đặc màu Đỏ/Vàng/Xanh. */
export function RiskBadge({ risk, size = FontSize.small }: { risk: Risk; size?: number }) {
  const theme = RiskTheme[risk];
  return (
    <View style={[styles.badge, { backgroundColor: theme.solid }]}>
      <Txt size={size} weight="bold" color={Colors.white}>
        {risk === 'red' ? '⚠ ' : ''}
        {theme.label}
      </Txt>
    </View>
  );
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
  badge: { alignSelf: 'flex-start', paddingHorizontal: Spacing.three, paddingVertical: Spacing.one, borderRadius: Radius.pill },
  signals: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});

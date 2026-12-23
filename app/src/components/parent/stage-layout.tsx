import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScrollWithHint } from '@/components/scroll-with-hint';
import { Spacing } from '@/constants/theme';

/**
 * Khung cho màn hình một việc trên máy bố mẹ: hình và lời ở giữa, nút nằm cố định bên dưới.
 * Máy nhỏ hoặc chữ cỡ lớn không đủ chỗ thì phần trên cuộn được, không bao giờ bị nút che.
 */
export function StageLayout({ children, buttons }: { children: ReactNode; buttons?: ReactNode }) {
  return (
    <View style={styles.root}>
      <ScrollWithHint contentStyle={styles.top}>{children}</ScrollWithHint>
      {buttons && <View style={styles.buttons}>{buttons}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: Spacing.three },
  top: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, paddingBottom: 0, paddingRight: 0 },
  buttons: { gap: Spacing.three },
});

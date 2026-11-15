import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BlobIcon } from '@/components/art/blob-icon';
import { Txt } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { FontSize, Spacing } from '@/constants/theme';

/** Tiêu đề mục có biểu tượng nét mực trên giọt bạc hà (cài đặt, thẻ thông tin). */
export function SectionHeading({ icon, title, seed, action }: { icon: IconName; title: string; seed?: number; action?: ReactNode }) {
  return (
    <View style={styles.row}>
      <BlobIcon icon={icon} size={40} seed={seed} />
      <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
        {title}
      </Txt>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  flex: { flex: 1 },
});

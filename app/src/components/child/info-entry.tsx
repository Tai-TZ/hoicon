import { Pressable, StyleSheet, View } from 'react-native';

import { BlobIcon } from '@/components/art/blob-icon';
import { Card, Icon, Txt } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Colors, FontSize, Spacing } from '@/constants/theme';

/** Lối vào một mục thông tin gia đình: biểu tượng trên giọt bạc hà, tên mục, một câu nói vì sao nên điền. */
export function InfoEntry({
  icon,
  title,
  why,
  seed,
  onPress,
}: {
  icon: IconName;
  title: string;
  why: string;
  seed?: number;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${why}`} onPress={onPress}>
      {({ pressed }) => (
        <Card style={pressed ? styles.pressed : undefined}>
          <View style={styles.row}>
            <BlobIcon icon={icon} size={44} seed={seed} />
            <View style={styles.flex}>
              <Txt weight="bold">{title}</Txt>
              <Txt size={FontSize.small} color={Colors.textMuted}>
                {why}
              </Txt>
            </View>
            <Icon name="chevron" size={16} color={Colors.primary} />
          </View>
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
});

import { Canvas, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { blobPath, blobShape } from '@/components/art/blob';
import { Icon } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Riso } from '@/constants/theme';

/**
 * Biểu tượng nét mực đặt trên một giọt bạc hà nhỏ (tiêu đề mục, chỗ trống).
 * Mực trên bạc hà đủ tương phản; không đặt chữ thường lên giọt.
 */
export function BlobIcon({ icon, size = 40, seed = 3 }: { icon: IconName; size?: number; seed?: number }) {
  const path = useMemo(() => blobPath(blobShape(seed, 7, 0.16), size / 2, size / 2, size * 0.44), [seed, size]);
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={path} color={Riso.blob} />
      </Canvas>
      <View style={styles.center}>
        <Icon name={icon} size={Math.round(size * 0.48)} color={Riso.ink} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});

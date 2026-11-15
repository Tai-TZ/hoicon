import { StyleSheet, View } from 'react-native';

import { ParentAvatar, SonAvatar } from '@/components/art/framed-avatar';

/** Hình mở đầu: bố mẹ và người con, mỗi người một khung tròn trên giọt bạc hà, đặt chồng nhẹ lên nhau. */
export function FamilyHero({ size = 170 }: { size?: number }) {
  const small = Math.round(size * 0.68);
  return (
    <View style={[styles.root, { width: size + small * 0.62, height: size + small * 0.3 }]}>
      <View style={[styles.parent, { top: size * 0.42 }]}>
        <ParentAvatar size={small} seed={11} />
      </View>
      <View style={styles.son}>
        <SonAvatar size={size} seed={7} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'relative' },
  parent: { position: 'absolute', left: 0 },
  son: { position: 'absolute', right: 0, top: 0 },
});

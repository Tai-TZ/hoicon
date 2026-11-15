import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Txt, useGuardedPress } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import type { Callee } from '@/lib/callees';
import { call } from '@/lib/speak';

/** Ô gọi một người: biểu tượng điện thoại, chữ "Gọi" và tên thật to; bấm một lần là gọi. */
function CallTile({ callee }: { callee: Callee }) {
  const press = useGuardedPress(() => call(callee.phone));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Gọi ${callee.name}`}
      onPress={press}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View style={styles.head}>
        <Icon name="phone" size={22} color={Colors.primary} />
        <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
          Gọi
        </Txt>
      </View>
      <Txt size={FontSize.parentBody - 2} weight="bold" center numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
        {callee.name}
      </Txt>
    </Pressable>
  );
}

/** Hàng gọi nhanh trên màn hình chính, tối đa 3 người để màn hình gọn. */
export function CallRow({ callees }: { callees: readonly Callee[] }) {
  if (!callees.length) return null;
  return (
    <View style={styles.row}>
      {callees.slice(0, 3).map((callee) => (
        <CallTile key={callee.key} callee={callee} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  tile: {
    flex: 1,
    minHeight: Touch.parent,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
});

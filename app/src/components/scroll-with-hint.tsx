import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';

/**
 * Vùng cuộn cho máy bố mẹ. Còn nội dung bên dưới chưa thấy thì hiện thanh "Còn nữa, bấm để đọc tiếp",
 * vì nhiều người lớn tuổi không biết kéo màn hình. `fit`: cao vừa nội dung (trong thẻ nổi), hết chỗ mới cuộn.
 */
export function ScrollWithHint({ children, contentStyle, fit }: { children: ReactNode; contentStyle?: ViewStyle; fit?: boolean }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const metrics = useRef({ content: 0, viewport: 0, y: 0 });
  const [hasMore, setHasMore] = useState(false);
  const bottomGap = Number(contentStyle?.paddingBottom ?? styles.content.paddingBottom) + Spacing.one;
  const refreshMore = () => {
    const m = metrics.current;
    // Khoảng trống chừa ở cuối không phải nội dung: chỉ còn nó thì đã đọc hết rồi.
    setHasMore(m.content - m.viewport - m.y > bottomGap);
  };

  return (
    <View style={fit ? styles.fit : styles.area}>
      <ScrollView
        ref={scroll}
        style={fit && styles.fit}
        contentContainerStyle={[styles.content, contentStyle]}
        showsVerticalScrollIndicator
        scrollEventThrottle={64}
        onLayout={(e) => {
          metrics.current.viewport = e.nativeEvent.layout.height;
          refreshMore();
        }}
        onContentSizeChange={(_, height) => {
          metrics.current.content = height;
          refreshMore();
        }}
        onScroll={(e) => {
          metrics.current.y = e.nativeEvent.contentOffset.y;
          refreshMore();
        }}>
        {children}
      </ScrollView>
      {hasMore && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đọc tiếp"
          style={styles.more}
          onPress={() => scroll.current?.scrollTo({ y: metrics.current.y + metrics.current.viewport * 0.75, animated: true })}>
          {/* Một dòng, tự thu nhỏ khi máy để cỡ chữ lớn để không bị xuống dòng lệch mép. */}
          <Txt
            size={FontSize.parentBody}
            weight="bold"
            color={Colors.white}
            center
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={styles.moreLabel}>
            ▼ Còn nữa, bấm để đọc tiếp
          </Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1 },
  fit: { flexGrow: 0, flexShrink: 1 },
  content: { gap: Spacing.three, paddingBottom: Spacing.six, paddingRight: Spacing.one },
  // Thanh ngang che phần thẻ bị cắt dở, để chữ không chồng lên nhau.
  more: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.card,
    borderWidth: 2,
    borderColor: Colors.text,
    backgroundColor: Colors.text,
  },
  moreLabel: { alignSelf: 'stretch', paddingHorizontal: Spacing.three },
});

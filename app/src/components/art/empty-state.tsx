import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FramedAvatar, type Figure } from '@/components/art/framed-avatar';
import { Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';

/**
 * Chỗ trống (chưa có gì để hiện): hình nét mực trong khung tròn, một câu nói rõ chuyện gì, một lối đi tiếp.
 * Để nhiều khoảng trắng như icon; `large` cho máy bố mẹ (chữ to hơn).
 */
export function EmptyState({
  title,
  body,
  figure = 'son',
  seed = 5,
  large,
  action,
}: {
  title: string;
  body?: string;
  figure?: Figure;
  seed?: number;
  large?: boolean;
  action?: ReactNode;
}) {
  return (
    <View style={styles.root}>
      <FramedAvatar size={large ? 150 : 110} figure={figure} seed={seed} animated={false} />
      <Txt size={large ? FontSize.parentLarge : FontSize.sub} weight="bold" center>
        {title}
      </Txt>
      {!!body && (
        <Txt size={large ? FontSize.parentBody : FontSize.body} color={Colors.textMuted} center>
          {body}
        </Txt>
      )}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four, paddingHorizontal: Spacing.three },
});

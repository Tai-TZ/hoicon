import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FramedAvatar } from '@/components/art/framed-avatar';
import { Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';

/** Tiêu đề của một thẻ trên máy con: hình đại diện nhỏ trong khung tròn, tên mục, dòng phụ, nút bên phải. */
export function TabHeader({ title, subtitle, right, seed = 7 }: { title: string; subtitle?: string; right?: ReactNode; seed?: number }) {
  return (
    <View style={styles.header}>
      <FramedAvatar size={52} animated={false} seed={seed} />
      <View style={styles.headerText}>
        <Txt size={FontSize.heading} weight="bold">
          {title}
        </Txt>
        {!!subtitle && (
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {subtitle}
          </Txt>
        )}
      </View>
      {right}
    </View>
  );
}

/**
 * Khung trang cuộn của máy con: nền giấy, kéo xuống để tải lại, bàn phím không che ô nhập.
 * `tab` = trang nằm trong thanh thẻ (tự chừa vùng tai thỏ); trang con có tiêu đề hệ thống thì không cần.
 */
export function Page({
  children,
  header,
  tab,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  header?: ReactNode;
  tab?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={tab ? ['top', 'left', 'right'] : ['left', 'right']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={tab ? 0 : 100}>
        {header}
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          // Kéo xuống là cất bàn phím: ô nhiều dòng không có nút "Xong".
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={Colors.primary} /> : undefined}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  headerText: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
});

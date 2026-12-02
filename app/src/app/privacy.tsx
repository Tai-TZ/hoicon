import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton, Card, Icon, TextLink, Txt } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import policy from '@/constants/privacy-policy.json';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';

// Cùng một nội dung với trang /privacy của máy chủ (backend/src/legal/privacy-policy.json, phải giống hệt:
// sửa ở đây rồi chạy `make policy`). Google Play cần chính sách ở một đường link công khai.
const SECTIONS = policy.sections as { id: string; icon: IconName; title: string; lines: string[] }[];

/** Cách Hỏi Con giữ dữ liệu, viết bằng lời thường. Mở được cả trước khi tạo gia đình. */
export default function Privacy() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <TextLink label="‹ Quay lại" onPress={close} />
        <Txt size={FontSize.heading} weight="bold">
          Hỏi Con giữ dữ liệu thế nào
        </Txt>
        {SECTIONS.map((section) => (
          <Card key={section.id}>
            <View style={styles.head}>
              <Icon name={section.icon} size={22} color={Colors.primary} />
              <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
                {section.title}
              </Txt>
            </View>
            {section.lines.map((line) => (
              <View key={line} style={styles.line}>
                <View style={styles.dot} />
                <Txt style={styles.flex}>{line}</Txt>
              </View>
            ))}
          </Card>
        ))}
        <BigButton label="Đã hiểu" icon="check" height={Touch.child + 8} fontSize={FontSize.sub} onPress={close} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  line: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 10, backgroundColor: Colors.primary },
  flex: { flex: 1 },
});

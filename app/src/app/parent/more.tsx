import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BlobIcon } from '@/components/art/blob-icon';
import { LeaveFamilyLink } from '@/components/parent/leave-link';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Icon, Txt, useGuardedPress } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useBackHome } from '@/hooks/use-back-home';
import { useTitles } from '@/hooks/use-titles';

/** "Xem thêm": những việc ít dùng hơn, mỗi việc một hàng to có câu giải thích. */
export default function ParentMoreScreen() {
  const router = useRouter();
  const t = useTitles();
  const back = useBackHome();
  const rows: { href: Href; icon: IconName; title: string; why: string }[] = [
    { href: '/parent/appointments', icon: 'calendar', title: 'Lịch hẹn', why: 'Đi khám, lấy thuốc' },
    { href: '/parent/notes', icon: 'heart', title: `Lời ${t.child} dặn`, why: `${t.Child} viết sẵn cho ${t.parent}` },
    { href: '/parent/lesson', icon: 'shield', title: 'Chiêu lừa tuần này', why: 'Mỗi tuần một kiểu' },
    { href: '/parent/call', icon: 'phone', title: 'Danh bạ để gọi', why: `Số ${t.child} đã lưu` },
  ];
  return (
    <SafeAreaView style={styles.screen}>
      <Txt size={FontSize.title} weight="bold">
        Xem thêm
      </Txt>
      <ScrollWithHint>
        {rows.map((row, index) => (
          <MoreRow key={row.title} {...row} seed={31 + index * 6} onPress={() => router.push(row.href)} />
        ))}
        <LeaveFamilyLink />
      </ScrollWithHint>
      <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} onPress={back} />
    </SafeAreaView>
  );
}

function MoreRow({ icon, title, why, seed, onPress }: { icon: IconName; title: string; why: string; seed: number; onPress: () => void }) {
  const press = useGuardedPress(onPress);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${why}`} onPress={press} style={({ pressed }) => pressed && styles.pressed}>
      <Card>
        <View style={styles.row}>
          <BlobIcon icon={icon} size={56} seed={seed} />
          <View style={styles.flex}>
            <Txt size={FontSize.parentBody} weight="bold">
              {title}
            </Txt>
            <Txt size={FontSize.sub} color={Colors.textMuted}>
              {why}
            </Txt>
          </View>
          <Icon name="chevron" size={20} color={Colors.primary} />
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
});

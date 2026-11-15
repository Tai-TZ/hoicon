import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FamilyHero } from '@/components/art/family-hero';
import { BigButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';

/**
 * Màn hình bắt đầu. Người con cài trước và tạo gia đình; máy bố mẹ chỉ cần nhập mã 6 số con đưa.
 * Nút của bố mẹ to nhất và nằm trên cùng.
 */
export default function Welcome() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <FamilyHero size={160} />
        <Txt size={FontSize.display} weight="bold">
          Hỏi Con
        </Txt>
        <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
          Khi bố mẹ không chắc, con luôn ở đó.
        </Txt>
      </View>
      <View style={styles.buttons}>
        <BigButton
          label="Tôi là bố mẹ"
          sub="Nhập mã con đưa"
          icon="parents"
          height={Touch.parentMain + 14}
          fontSize={FontSize.parentLarge}
          onPress={() => router.push('/join')}
        />
        <BigButton
          label="Tôi là con"
          sub="Tạo gia đình mới"
          icon="person"
          tone="paper"
          height={Touch.parentMain}
          fontSize={FontSize.parentLarge}
          onPress={() => router.push('/create-family')}
        />
        <View style={styles.links}>
          <TextLink label="Đã có mã từ người nhà? Nhập mã" center onPress={() => router.push({ pathname: '/join', params: { who: 'child' } })} />
          <TextLink label="Hỏi Con giữ dữ liệu thế nào" color={Colors.textMuted} size={FontSize.small} center onPress={() => router.push('/privacy')} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, padding: Spacing.four },
  top: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  buttons: { gap: Spacing.three },
  links: { alignItems: 'center' },
});

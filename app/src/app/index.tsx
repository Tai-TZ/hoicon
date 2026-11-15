import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadingScreen } from '@/components/loading';
import { SonAvatar } from '@/components/art/framed-avatar';
import { BigButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useSession } from '@/lib/session';

/** Điểm vào: đưa máy tới đúng chỗ theo phiên đăng nhập đã lưu. */
export default function Index() {
  const { status, member, refresh } = useSession();
  const [retrying, setRetrying] = useState(false);

  if (status === 'loading' || retrying) return <LoadingScreen />;
  if (status === 'signedOut') return <Redirect href="/welcome" />;
  if (status === 'signedIn' && member) return <Redirect href={member.role === 'parent' ? '/parent' : '/child'} />;

  // Có khoá nhưng lần đầu mở đã mất mạng: chưa biết là ai trong gia đình.
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.center}>
        <SonAvatar size={170} />
        <Txt size={FontSize.heading} weight="bold" center>
          Chưa kết nối được
        </Txt>
        <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
          Kiểm tra wifi hoặc 4G rồi bấm Thử lại nhé.
        </Txt>
      </View>
      <BigButton
        label="Thử lại"
        icon="retry"
        height={Touch.parentMain}
        onPress={() => {
          setRetrying(true);
          refresh().finally(() => setRetrying(false));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, padding: Spacing.four },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
});

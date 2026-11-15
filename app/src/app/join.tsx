import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ParentAvatar } from '@/components/art/framed-avatar';
import { LoadingDots } from '@/components/loading';
import { CodeBoxes, Keypad } from '@/components/onboarding/keypad';
import { TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { ApiError, pairDevice } from '@/lib/api';
import { useSession } from '@/lib/session';
import { say, stopSpeaking } from '@/lib/speak';

const CODE_LENGTH = 6;

/**
 * Nhập mã ghép máy 6 số. Bố mẹ dùng bàn phím số to trên màn hình; đủ 6 số thì tự gửi.
 * Ghép xong, phiên đăng nhập đổi và app tự chuyển sang màn hình của vai đó.
 */
export default function Join() {
  const router = useRouter();
  const { who } = useLocalSearchParams<{ who?: string }>();
  const forChild = who === 'child';
  const { signIn } = useSession();
  const { height } = useWindowDimensions();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!forChild) say('Nhập mã sáu số con đưa nhé.');
    return () => stopSpeaking();
  }, [forChild]);

  const submit = (full: string) => {
    setBusy(true);
    pairDevice(full)
      .then((session) => signIn(session))
      .catch((e: unknown) => {
        const message =
          e instanceof ApiError && e.kind === 'invalid'
            ? `Mã chưa đúng hoặc đã hết hạn. Nhờ ${forChild ? 'người nhà' : 'con'} tạo mã mới nhé.`
            : e instanceof ApiError
              ? e.message
              : 'Chưa ghép được. Thử lại nhé.';
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
        setError(message);
        setCode('');
        if (!forChild) say(message);
      })
      .finally(() => setBusy(false));
  };

  const press = (digit: string) => {
    if (busy || code.length >= CODE_LENGTH) return;
    setError(null);
    const next = code + digit;
    setCode(next);
    if (next.length === CODE_LENGTH) submit(next);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <TextLink label="‹ Quay lại" onPress={() => router.back()} />
      </View>
      <View style={styles.top}>
        {/* Màn hình cao thì có hình bố mẹ; máy nhỏ ưu tiên chỗ cho bàn phím số. */}
        {height >= 760 && (
          <View style={styles.hero}>
            <ParentAvatar size={96} animated={false} />
          </View>
        )}
        <Txt size={FontSize.heading} weight="bold" center>
          Nhập mã ghép máy
        </Txt>
        <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
          {forChild ? 'Mã 6 số do người nhà tạo trong mục Gia đình.' : 'Mã 6 số hiện trên máy của con.'}
        </Txt>
        <CodeBoxes value={code} length={CODE_LENGTH} error={!!error} />
        <View style={styles.status}>
          {busy ? (
            <LoadingDots />
          ) : (
            !!error && (
              <Txt size={FontSize.parentBody} weight="semibold" color={Colors.dangerText} center>
                {error}
              </Txt>
            )
          )}
        </View>
      </View>
      <Keypad
        keyHeight={height < 760 ? Touch.parent - 12 : Touch.parent}
        disabled={busy}
        onDigit={press}
        onBackspace={() => {
          setError(null);
          setCode((c) => c.slice(0, -1));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingBottom: Spacing.three },
  header: { alignItems: 'flex-start' },
  top: { flex: 1, justifyContent: 'center', gap: Spacing.three },
  status: { minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center' },
});

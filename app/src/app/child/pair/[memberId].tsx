import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Page } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { SonAvatar } from '@/components/art/framed-avatar';
import { BigButton, Card, SmallButton, Txt } from '@/components/ui';
import { Colors, Fonts, FontSize, Spacing, Touch } from '@/constants/theme';
import { useFocusedPolling } from '@/hooks/use-focused-polling';
import { useNow } from '@/hooks/use-now';
import { useTitles } from '@/hooks/use-titles';
import { createPairingCode, errorMessage } from '@/lib/api';
import { clock } from '@/lib/format';
import { whichParent } from '@/lib/honorific';
import { useSession } from '@/lib/session';
import type { PairingCode } from '@/types/api';

const CHECK_PAIRED_MS = 5000;

/**
 * "Ghép máy của bố mẹ": tạo mã 6 số cho một người trong gia đình và hiện thật to để nhập trên máy kia.
 * Mã dùng một lần, hết hạn sau 15 phút. Máy kia nhập xong thì màn hình này tự báo đã ghép.
 */
export default function PairScreen() {
  const router = useRouter();
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  const { members, refresh } = useSession();
  const t = useTitles(memberId);
  const now = useNow();
  const member = members.find((m) => m.id === memberId);
  // Người này chưa có máy lúc mở màn hình: khi `has_device` thành true nghĩa là vừa ghép xong.
  const [hadDevice] = useState(() => member?.has_device ?? true);
  const [code, setCode] = useState<PairingCode | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(() => {
    createPairingCode(memberId)
      .then(setCode)
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tạo được mã.')))
      .finally(() => setBusy(false));
  }, [memberId]);

  useEffect(() => {
    create();
  }, [create]);

  const renew = () => {
    setBusy(true);
    setError(null);
    setCode(null);
    create();
  };

  const paired = !hadDevice && !!member?.has_device;
  const expired = !!code && Date.parse(code.expires_at) <= now;
  useFocusedPolling(refresh, CHECK_PAIRED_MS, !!code && !expired && !paired);

  const isParent = member?.role === 'parent';
  const who = isParent ? whichParent(t, memberId) : (member?.display_name ?? 'người này');

  if (paired) {
    return (
      <Page>
        <View style={styles.done}>
          <SonAvatar size={150} />
          <Txt size={FontSize.heading} weight="bold" center>
            Đã ghép xong máy của {who}!
          </Txt>
          <Txt color={Colors.textMuted} center>
            {isParent
              ? `Từ giờ ${t.parent} hỏi gì, bạn đều thấy ở thẻ Cảnh báo. Nhắc ${t.parent} bấm “Đồng ý” khi máy hỏi cho phép báo tin.`
              : 'Máy đó đã vào gia đình.'}
          </Txt>
          <BigButton label="Xong" icon="check" height={Touch.child + 4} fontSize={FontSize.sub} onPress={() => router.back()} />
        </View>
      </Page>
    );
  }

  const minutesLeft = code ? Math.max(0, Math.ceil((Date.parse(code.expires_at) - now) / 60_000)) : 0;

  return (
    <Page>
      <Txt size={FontSize.heading} weight="bold">
        Ghép máy của {who}
      </Txt>
      <Card>
        <Txt weight="bold">Trên máy của {who}:</Txt>
        <Txt>1. Cài app Hỏi Con.</Txt>
        <Txt>2. Mở app, bấm {isParent ? '“Tôi là bố mẹ”' : '“Đã có mã từ người nhà? Nhập mã”'}.</Txt>
        <Txt>3. Nhập 6 số dưới đây.</Txt>
      </Card>

      <View style={styles.codeBox} accessible accessibilityLabel={code ? `Mã ghép: ${code.code.split('').join(' ')}` : 'Đang tạo mã'}>
        {busy && <LoadingDots />}
        {code && !expired && (
          <>
            <Txt size={FontSize.code} weight="bold" color={Colors.primary} style={styles.code} numberOfLines={1} adjustsFontSizeToFit>
              {code.code.slice(0, 3)} {code.code.slice(3)}
            </Txt>
            <Txt color={Colors.textMuted} center>
              Dùng được tới {clock(code.expires_at)} (còn khoảng {minutesLeft} phút), chỉ một lần.
            </Txt>
          </>
        )}
        {expired && (
          <Txt weight="bold" color={Colors.warnText} center>
            Mã đã hết hạn. Tạo mã mới nhé.
          </Txt>
        )}
        {!!error && (
          <Txt color={Colors.dangerText} center>
            {error}
          </Txt>
        )}
      </View>

      {!busy && <SmallButton label="Tạo mã mới" icon="retry" tone={expired || error ? 'primary' : 'paper'} onPress={renew} />}
      <Txt size={FontSize.small} color={Colors.textMuted} center>
        Không đọc mã này qua điện thoại cho người lạ. Ai có mã đều vào được gia đình bạn trong 15 phút.
      </Txt>
    </Page>
  );
}

const styles = StyleSheet.create({
  codeBox: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four, minHeight: 140, justifyContent: 'center' },
  code: { fontFamily: Fonts.bold, letterSpacing: 6 },
  done: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.four },
});

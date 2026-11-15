import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadingDots } from '@/components/loading';
import { Card, Chip, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useFocusedPolling } from '@/hooks/use-focused-polling';
import { ApiError, deleteVoiceProfile, errorMessage, getVoiceProfile, previewMyVoice } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import type { Titles } from '@/lib/honorific';
import { useSession } from '@/lib/session';
import { playPreview, stopSpeaking } from '@/lib/speak';
import type { VoiceProfile, VoiceStatus } from '@/types/api';

const POLL_MS = 5000;

const STATUS_LABEL: Record<VoiceStatus, string> = {
  none: 'Chưa có',
  pending: 'Đang chờ tạo',
  processing: 'Đang tạo giọng',
  ready: 'Đã sẵn sàng',
  failed: 'Chưa tạo được',
};

/** Những điều cần biết trước khi ghi giọng: lưu ở đâu, ai dùng, giọng được và không được đọc gì. */
export function voiceTerms(t: Titles, provider: string | null): string[] {
  return [
    'Giọng nói là dữ liệu sinh trắc học, thuộc loại dữ liệu cá nhân nhạy cảm. Chỉ ghi giọng của chính bạn, và chỉ khi bạn đồng ý.',
    `Mẫu giọng được lưu mã hoá và gửi cho dịch vụ tạo giọng${provider ? ` (${provider})` : ''} để tạo giọng đọc.`,
    `Giọng chỉ dùng trên máy của ${t.parent} trong gia đình này.`,
    `Giọng chỉ đọc lời bạn tự viết (lời nhắn, lời dặn). Không bao giờ đọc cảnh báo lừa đảo, cấp cứu, chữ tuỳ ý, hay bất cứ câu nào nói chuyện tiền, mã OTP, đường link: kẻ gian có chiếm được tài khoản của bạn cũng không mượn được giọng để xin tiền ${t.parent}.`,
    `Máy của ${t.parent} luôn ghi rõ “Giọng ${t.child} do máy tạo”.`,
    'Bạn xoá được mẫu giọng và giọng đã tạo bất cứ lúc nào.',
  ];
}

/** "Giọng của tôi": trạng thái giọng do máy tạo của người con đang dùng máy, ghi lại, xoá. */
export function VoiceProfileCard({ t }: { t: Titles }) {
  const router = useRouter();
  const { refresh } = useSession();
  const [profile, setProfile] = useState<VoiceProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  // Nghe một câu cố định đọc bằng giọng do máy tạo của chính mình, để xem có giống không trước khi bật.
  const preview = () => {
    if (previewing) {
      stopSpeaking();
      setPreviewing(false);
      return;
    }
    setPreviewing(true);
    setError(null);
    playPreview(() => previewMyVoice(), {
      onError: (e) =>
        setError(
          e instanceof ApiError && e.status === 409
            ? 'Giọng chưa sẵn sàng, chờ thêm chút nhé.'
            : e instanceof ApiError && e.kind === 'unavailable'
              ? 'Máy chủ chưa bật dịch vụ tạo giọng.'
              : errorMessage(e, 'Chưa nghe thử được.'),
        ),
      onEnd: () => setPreviewing(false),
    });
  };

  const load = useCallback(async () => {
    try {
      setProfile(await getVoiceProfile());
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được thông tin giọng.'));
    }
  }, []);

  // Đang tạo giọng: hỏi lại vài giây một lần tới khi xong; xong thì tải lại gia đình để bật lựa chọn giọng.
  const working = profile?.status === 'pending' || profile?.status === 'processing';
  useFocusedPolling(
    async () => {
      const before = profile?.status;
      const next = await getVoiceProfile();
      setProfile(next);
      if (before !== next.status) await refresh();
    },
    POLL_MS,
    working,
  );
  useFocusedPolling(load, 60_000, !working);

  const remove = async () => {
    const ok = await confirm({
      title: 'Xoá giọng của bạn?',
      message: `Mẫu giọng và giọng đã tạo bị xoá hẳn. Máy của ${t.parent} sẽ quay về giọng máy nếu đang dùng giọng của bạn.`,
      confirmLabel: 'Xoá giọng',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    deleteVoiceProfile()
      .then(() => Promise.all([load(), refresh()]))
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa xoá được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (!profile) {
    return <Card>{error ? <Txt color={Colors.dangerText}>{error}</Txt> : <LoadingDots />}</Card>;
  }

  if (!profile.enabled) {
    return (
      <Card>
        <Txt color={Colors.textMuted}>
          Máy chủ của Hỏi Con chưa bật dịch vụ tạo giọng, nên chưa dùng được giọng của bạn. {t.Parent} vẫn nghe được lời nhắn thoại và lời
          dặn bạn tự ghi âm.
        </Txt>
      </Card>
    );
  }

  return (
    <Card>
      <View style={styles.row}>
        <Txt weight="bold" style={styles.flex}>
          Giọng do máy tạo
        </Txt>
        <Chip
          label={STATUS_LABEL[profile.status]}
          icon={profile.status === 'ready' ? 'checkCircle' : 'voice'}
          color={profile.status === 'ready' ? Colors.primary : profile.status === 'failed' ? Colors.dangerText : Colors.textMuted}
        />
      </View>
      {working && <LoadingDots size={10} />}
      {profile.status === 'failed' && !!profile.error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {profile.error}
        </Txt>
      )}
      {voiceTerms(t, profile.provider).map((line) => (
        <Txt key={line} size={FontSize.small} color={Colors.textMuted}>
          • {line}
        </Txt>
      ))}
      {profile.status === 'ready' && (
        <SmallButton label={previewing ? 'Dừng' : 'Nghe thử giọng của tôi'} icon="speaker" tone="primary" onPress={preview} />
      )}
      {!working && (
        <SmallButton
          label={profile.status === 'ready' ? 'Ghi lại giọng' : 'Ghi giọng của tôi'}
          icon="mic"
          tone={profile.status === 'ready' ? 'paper' : 'primary'}
          disabled={busy}
          onPress={() => router.push('/child/voice')}
        />
      )}
      {profile.status !== 'none' && <SmallButton label="Xoá giọng của tôi" icon="trash" disabled={busy} onPress={() => void remove()} />}
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

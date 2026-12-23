import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { voiceTerms } from '@/components/child/voice-profile-card';
import { Page } from '@/components/child/page';
import { CheckRow } from '@/components/form';
import { LoadingDots } from '@/components/loading';
import { BigButton, Card, SectionTitle, SmallButton, Txt } from '@/components/ui';
import { VoiceRecorderBox } from '@/components/voice-recorder';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import { ApiError, errorMessage, getVoiceProfile, getVoiceScript, uploadVoiceSample } from '@/lib/api';
import { discardRecording, recordingBase64, RecordingTooLargeError, SAMPLE_MAX_BYTES, SAMPLE_RECORDING } from '@/lib/recording';
import type { VoiceProfile, VoiceScript } from '@/types/api';

/**
 * Ghi mẫu giọng để tạo giọng đọc của người con: đọc câu đồng ý rồi đoạn văn trong một lần ghi,
 * nghe lại, đánh dấu đồng ý rồi mới gửi.
 */
export default function VoiceSampleScreen() {
  const router = useRouter();
  const t = useTitles();
  const [script, setScript] = useState<VoiceScript | null>(null);
  const [profile, setProfile] = useState<VoiceProfile | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useVoiceRecorder(SAMPLE_RECORDING, script?.max_seconds ?? 120);

  useEffect(() => {
    Promise.all([getVoiceScript(), getVoiceProfile()])
      .then(([nextScript, nextProfile]) => {
        setScript(nextScript);
        setProfile(nextProfile);
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải được đoạn văn mẫu.')));
  }, []);

  const longEnough = !!script && recorder.seconds >= script.min_seconds;
  const canSend = !!recorder.uri && longEnough && consent && !busy && !recorder.recording;

  const send = async () => {
    if (!recorder.uri || !canSend) return;
    setBusy(true);
    setError(null);
    try {
      await uploadVoiceSample(await recordingBase64(recorder.uri, SAMPLE_MAX_BYTES));
      discardRecording(recorder.uri);
      router.back();
    } catch (e) {
      setError(
        e instanceof RecordingTooLargeError
          ? e.message
          : e instanceof ApiError && e.kind === 'unavailable'
            ? 'Máy chủ chưa bật dịch vụ tạo giọng.'
            : errorMessage(e, 'Chưa gửi được, thử lại nhé.'),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!script) {
    return (
      <Page>
        <View style={styles.center}>
          {error ? (
            <>
              <Txt color={Colors.dangerText} center>
                {error}
              </Txt>
              <SmallButton label="Quay lại" onPress={() => router.back()} />
            </>
          ) : (
            <LoadingDots />
          )}
        </View>
      </Page>
    );
  }

  return (
    <Page>
      <Txt color={Colors.textMuted}>
        Ở chỗ yên tĩnh, bấm ghi rồi đọc to câu đồng ý, đọc tiếp đoạn văn bên dưới trong cùng một lần ghi (khoảng {script.min_seconds}–
        {script.max_seconds} giây).
      </Txt>
      <SectionTitle>1. Câu đồng ý</SectionTitle>
      <Card color={Colors.primarySoft}>
        <Txt size={FontSize.sub} weight="semibold">
          “{script.consent}”
        </Txt>
      </Card>
      <SectionTitle>2. Đoạn văn</SectionTitle>
      <Card>
        <Txt size={FontSize.sub}>{script.passage}</Txt>
      </Card>

      <VoiceRecorderBox recorder={recorder} maxSeconds={script.max_seconds} minSeconds={script.min_seconds} startLabel="Bắt đầu ghi" />

      <Card>
        {voiceTerms(t, profile?.provider ?? null).map((line) => (
          <Txt key={line} size={FontSize.small} color={Colors.textMuted}>
            • {line}
          </Txt>
        ))}
        <CheckRow label="Đồng ý tạo giọng từ bản ghi này" checked={consent} onChange={setConsent}>
          <Txt weight="semibold">
            Tôi đồng ý cho Hỏi Con tạo giọng của tôi từ bản ghi này, chỉ để đọc lời tôi viết trên máy của {t.parent}.
          </Txt>
        </CheckRow>
      </Card>

      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton
        label={busy ? 'Đang gửi…' : 'Gửi mẫu giọng'}
        icon="send"
        height={Touch.child + 4}
        fontSize={FontSize.sub}
        disabled={!canSend}
        onPress={() => void send()}
      />
      {!!recorder.uri && !longEnough && (
        <Txt size={FontSize.small} color={Colors.warnText} center>
          Bản ghi cần dài ít nhất {script.min_seconds} giây.
        </Txt>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
});

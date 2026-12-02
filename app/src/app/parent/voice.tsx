import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/art/framed-avatar';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { answerVoiceProposal, ApiError, previewVoiceProposal } from '@/lib/api';
import { useSession } from '@/lib/session';
import { playPreview, say, stopSpeaking } from '@/lib/speak';

type Step = 'ask' | 'busy' | 'approved' | 'declined';

/**
 * "Con đề xuất, bố mẹ đồng ý": con muốn đổi giọng đọc trên máy này (nhất là giọng do máy tạo từ giọng con).
 * Bố mẹ nghe thử, rồi chọn Đồng ý hay Giữ giọng cũ. Chưa trả lời thì máy vẫn đọc bằng giọng cũ.
 */
export default function ParentVoiceScreen() {
  const router = useRouter();
  const t = useTitles();
  const { family, refresh } = useSession();
  const proposal = family?.voice_proposal ?? null;
  const [step, setStep] = useState<Step>('ask');
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Đọc to lời đề xuất một lần khi mở màn hình.
  const intro = useRef(proposal ? `${proposal.proposed_by_name} muốn đổi giọng đọc. ${proposal.summary} ${t.Parent} bấm Nghe thử nhé.` : '');
  useEffect(() => {
    const text = intro.current;
    const timer = text ? setTimeout(() => say(text), 400) : undefined;
    return () => {
      clearTimeout(timer);
      stopSpeaking();
    };
  }, []);

  const back = () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };

  const listen = () => {
    setProblem(null);
    setListening(true);
    playPreview(() => previewVoiceProposal(), {
      onError: (e) => {
        const text = e instanceof ApiError ? e.message : 'Chưa nghe thử được, thử lại sau nhé.';
        setProblem(text);
        say(text);
      },
      onEnd: () => setListening(false),
    });
  };

  const answer = (approve: boolean) => {
    stopSpeaking();
    setStep('busy');
    setProblem(null);
    answerVoiceProposal(approve)
      .then(() => {
        setStep(approve ? 'approved' : 'declined');
        say(approve ? `Đã đồng ý. Máy sẽ đọc bằng giọng mới. ${t.Child} cũng được báo.` : `Máy giữ giọng cũ. ${t.Child} cũng được báo.`);
        refresh().catch(() => undefined);
      })
      .catch((e: unknown) => {
        const text = e instanceof ApiError ? e.message : `Chưa gửi được. ${t.Parent} thử lại nhé.`;
        setStep('ask');
        setProblem(text);
        say(text);
        refresh().catch(() => undefined);
      });
  };

  const done = step === 'approved' || step === 'declined';

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollWithHint>
        <View style={styles.top}>
          <SonAvatar size={140} />
        </View>
        {done ? (
          <Card>
            <Txt size={FontSize.parentLarge} weight="bold" center>
              {step === 'approved' ? 'Đã đồng ý giọng mới' : 'Máy giữ giọng cũ'}
            </Txt>
            <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
              {t.Child} cũng được báo rồi.
            </Txt>
          </Card>
        ) : proposal ? (
          <Card>
            <Txt size={FontSize.parentLarge} weight="bold">
              {proposal.proposed_by_name} muốn đổi giọng đọc
            </Txt>
            <Txt size={FontSize.parentBody}>{proposal.summary}</Txt>
            <Txt size={FontSize.sub} color={Colors.textMuted}>
              Chưa đồng ý thì máy vẫn đọc bằng giọng cũ. {t.Parent} không chắc thì gọi hỏi {t.child} trước.
            </Txt>
          </Card>
        ) : (
          <Card>
            <Txt size={FontSize.parentLarge} weight="bold" center>
              Không có gì cần {t.parent} đồng ý
            </Txt>
          </Card>
        )}
        {!!problem && (
          <Txt size={FontSize.parentBody} color={Colors.dangerText} center>
            {problem}
          </Txt>
        )}
      </ScrollWithHint>

      <View style={styles.buttons}>
        {proposal && !done && (
          <>
            <BigButton
              label={listening ? 'Đang đọc…' : 'Nghe thử'}
              icon="speaker"
              tone="soft"
              height={Touch.parentMain}
              fontSize={30}
              disabled={listening || step === 'busy'}
              onPress={listen}
            />
            <View style={styles.row}>
              <BigButton label="Giữ giọng cũ" icon="back" tone="paper" height={Touch.parent + 8} fontSize={22} style={styles.flex} disabled={step === 'busy'} onPress={() => answer(false)} />
              <BigButton label="Đồng ý" icon="check" height={Touch.parent + 8} fontSize={24} style={styles.flex} disabled={step === 'busy'} onPress={() => answer(true)} />
            </View>
          </>
        )}
        <BigButton label="Về màn hình chính" icon="back" tone="paper" height={Touch.parent} fontSize={22} onPress={back} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, padding: Spacing.four, gap: Spacing.three },
  top: { alignItems: 'center', marginBottom: Spacing.two },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
});

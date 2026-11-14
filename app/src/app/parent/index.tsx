import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ParentHome } from '@/components/parent/home';
import { ListenView } from '@/components/parent/listen';
import { NotifyIntro } from '@/components/parent/notify-intro';
import { ProcessingView } from '@/components/parent/processing';
import { ResultView } from '@/components/parent/result';
import { SonAvatar } from '@/components/son-avatar';
import { BigButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useNotificationPermission } from '@/hooks/use-notification-permission';
import { useTitles } from '@/hooks/use-titles';
import { ApiError, ask } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import { syncMedications } from '@/lib/medications';
import { pickPhoto } from '@/lib/photo';
import { call, say, stopSpeaking } from '@/lib/speak';
import { StorageKeys } from '@/lib/storage-keys';
import { uuid } from '@/lib/uuid';
import type { AskEvent } from '@/types/api';

/** Một câu hỏi. `requestId` giữ nguyên khi bấm "Thử lại" để máy chủ không báo con hai lần. */
type Question = { imageUri?: string; text?: string; requestId: string };

type Problem = 'network' | 'busy' | 'camera' | 'photo';

type Stage =
  | { name: 'home' }
  | { name: 'listen' }
  | { name: 'processing'; question: Question }
  | { name: 'result'; event: AskEvent }
  | { name: 'error'; problem: Problem; detail?: string; retryAfter?: number | null; question?: Question };

function problemText(problem: Problem, t: Titles, retryAfter?: number | null): { title: string; body: string } {
  switch (problem) {
    case 'busy': {
      const wait = retryAfter && retryAfter >= 60 ? `khoảng ${Math.ceil(retryAfter / 60)} phút` : 'một lát';
      return { title: 'Máy đang bận', body: `${t.Parent} chờ ${wait} rồi bấm Thử lại nhé.` };
    }
    case 'camera':
      return {
        title: 'Chưa mở được máy ảnh',
        body: `Máy chưa cho phép dùng máy ảnh. ${t.Parent} nhờ ${t.child} bật trong Cài đặt nhé.`,
      };
    case 'photo':
      return { title: 'Chưa mở được ảnh', body: `${t.Parent} thử chụp lại hoặc chọn ảnh khác nhé.` };
    default:
      // Không hiện chữ kỹ thuật cho bố mẹ: sẽ tưởng mình làm hỏng máy.
      return {
        title: `${t.Child} chưa xem được`,
        body: `Mạng đang trục trặc, không phải lỗi của ${t.parent} đâu. ${t.Parent} bấm Thử lại, hoặc gọi ${t.child} nhé.`,
      };
  }
}

/** Máy bố mẹ: mỗi màn hình một việc (chính → nghe → đang xem → kết quả). */
export default function ParentScreen() {
  const router = useRouter();
  const t = useTitles();
  const [stage, setStage] = useState<Stage>({ name: 'home' });
  // Giữ thread_id khi bấm "Hỏi thêm" để câu sau nối tiếp câu trước.
  const [threadId, setThreadId] = useState<string | null>(null);
  // Bấm "Thôi, quay lại" khi đang chờ: bỏ qua kết quả của lần hỏi đó nếu nó về sau.
  const requestSeq = useRef(0);

  // Lần đầu vào sau khi ghép máy: giải thích rồi mới hỏi quyền thông báo.
  const { permission, request } = useNotificationPermission();
  const [introDone, setIntroDone] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(StorageKeys.notifyIntroDone)
      .then((value) => setIntroDone(value === '1'))
      .catch(() => setIntroDone(true));
  }, []);

  const phone = t.childPhone;
  const callChild = phone ? () => call(phone) : null;

  const finishIntro = (allow: boolean) => {
    setIntroDone(true);
    AsyncStorage.setItem(StorageKeys.notifyIntroDone, '1').catch(() => undefined);
    if (!allow) return;
    request()
      .then((state) => {
        // Có quyền rồi thì đặt lời nhắc uống thuốc ngay.
        if (state === 'granted') syncMedications({ parent: t.parent }).catch(() => undefined);
      })
      .catch(() => undefined);
  };

  const showError = (problem: Problem, question?: Question, detail?: string, retryAfter?: number | null) => {
    say(problemText(problem, t, retryAfter).body);
    setStage({ name: 'error', problem, question, detail, retryAfter });
  };

  const submit = (question: Question, thread: string | null) => {
    const id = ++requestSeq.current;
    setStage({ name: 'processing', question });
    say(`${t.Child} đang xem giúp ${t.parent}, ${t.parent} chờ ${t.child} một chút nhé.`);
    ask({ ...question, threadId: thread })
      .then((event) => {
        if (id !== requestSeq.current) return;
        setThreadId(event.thread_id);
        setStage({ name: 'result', event });
      })
      .catch((e: unknown) => {
        if (id !== requestSeq.current) return;
        const busy = e instanceof ApiError && e.kind === 'rate_limited';
        showError(busy ? 'busy' : 'network', question, e instanceof Error ? e.message : '', busy ? e.retryAfter : null);
      });
  };

  const capture = (source: 'camera' | 'library') => {
    pickPhoto(source)
      .then((picked) => {
        if (picked.status === 'picked') submit({ imageUri: picked.uri, requestId: uuid() }, null);
        else if (picked.status === 'denied') showError('camera');
      })
      .catch((e: unknown) => showError('photo', undefined, e instanceof Error ? e.message : ''));
  };

  const goHome = () => {
    requestSeq.current++;
    stopSpeaking();
    setThreadId(null);
    setStage({ name: 'home' });
  };

  // Chưa biết có cần màn hình giải thích không: chờ một nhịp, tránh chào rồi bị ngắt.
  if (permission === null || introDone === null) return <SafeAreaView style={styles.screen} />;

  if (permission === 'undetermined' && !introDone) {
    return (
      <SafeAreaView style={styles.screen}>
        <NotifyIntro onAllow={() => finishIntro(true)} onLater={() => finishIntro(false)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      {stage.name === 'home' && (
        <ParentHome
          onCamera={() => capture('camera')}
          onLibrary={() => capture('library')}
          onSpeak={() => {
            setThreadId(null);
            setStage({ name: 'listen' });
          }}
          onCall={callChild}
          onMedications={() => {
            stopSpeaking();
            router.push('/parent/medications');
          }}
        />
      )}
      {stage.name === 'listen' && (
        <ListenView onSend={(text) => submit({ text, requestId: uuid() }, threadId)} onCancel={goHome} />
      )}
      {stage.name === 'processing' && (
        <ProcessingView imageUri={stage.question.imageUri} text={stage.question.text} onCancel={goHome} onCall={callChild} />
      )}
      {stage.name === 'result' && (
        <ResultView
          key={stage.event.id}
          event={stage.event}
          onDone={goHome}
          onAskMore={() => {
            stopSpeaking();
            setStage({ name: 'listen' });
          }}
          onCall={callChild}
        />
      )}
      {stage.name === 'error' && (
        <ErrorView
          stage={stage}
          t={t}
          onRetry={(question) => submit(question, threadId)}
          onCall={callChild}
          onHome={goHome}
        />
      )}
    </SafeAreaView>
  );
}

function ErrorView({
  stage,
  t,
  onRetry,
  onCall,
  onHome,
}: {
  stage: Extract<Stage, { name: 'error' }>;
  t: Titles;
  onRetry: (question: Question) => void;
  onCall: (() => void) | null;
  onHome: () => void;
}) {
  const text = problemText(stage.problem, t, stage.retryAfter);
  const question = stage.question;
  return (
    <View style={styles.error}>
      <SonAvatar size={140} />
      <Txt size={FontSize.heading} weight="bold" center>
        {text.title}
      </Txt>
      <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
        {text.body}
      </Txt>
      {__DEV__ && !!stage.detail && (
        <Txt size={FontSize.small} color={Colors.textMuted} center>
          {stage.detail}
        </Txt>
      )}
      <View style={styles.errorButtons}>
        {question && <BigButton label="Thử lại" icon="retry" height={110} fontSize={30} onPress={() => onRetry(question)} />}
        {stage.problem === 'camera' && (
          <BigButton label="Mở Cài đặt" icon="camera" height={Touch.parentMain} onPress={() => Linking.openSettings().catch(() => undefined)} />
        )}
        {onCall && <BigButton label={`Gọi ${t.child}`} icon="phone" tone="paper" height={84} onPress={onCall} />}
        <BigButton label="Về màn hình chính" tone="paper" height={Touch.parent} onPress={onHome} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  error: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  errorButtons: { alignSelf: 'stretch', gap: Spacing.three, marginTop: Spacing.three },
});

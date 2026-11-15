import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/art/framed-avatar';
import { LoadingDots } from '@/components/loading';
import { BigButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { answerCheckin } from '@/lib/api';
import { markAsked } from '@/lib/checkins';
import type { Titles } from '@/lib/honorific';
import { call, say, stopSpeaking } from '@/lib/speak';
import { vietnamNow } from '@/lib/vn-time';
import type { CheckinStatus } from '@/types/api';

type Answer = Exclude<CheckinStatus, 'missed'>;
type Stage = { name: 'ask' } | { name: 'sending'; answer: Answer } | { name: 'failed'; answer: Answer } | { name: 'done'; answer: Answer };

const EMERGENCY_NUMBER = '115';

function confirmation(answer: Answer, t: Titles): string {
  switch (answer) {
    case 'good':
      return `${t.Child} biết rồi, chúc ${t.parent} một ngày vui.`;
    case 'tired':
      return `${t.Parent} nghỉ ngơi nhé, ${t.child} sẽ hỏi thăm.`;
    default:
      return `${t.Child} đã được báo. Nếu đau ngực, khó thở, ${t.parent} gọi 115 ngay.`;
  }
}

/**
 * Hỏi thăm mỗi sáng trên máy bố mẹ: toàn màn hình, nhẹ nhàng, ba nút thật to. Mở tự động khi vào app sau
 * giờ hỏi thăm (mỗi ngày một lần) hoặc khi bấm lời nhắc. "Không khoẻ" báo con ngay và có nút gọi.
 */
export default function CheckinScreen() {
  const router = useRouter();
  const t = useTitles();
  const [stage, setStage] = useState<Stage>({ name: 'ask' });
  const phone = t.childPhone;

  useEffect(() => {
    // Đã hiện thì hôm nay không tự hỏi lại nữa (kể cả khi bấm "Để sau").
    markAsked(vietnamNow().day);
    const timer = setTimeout(() => say(`Hôm nay ${t.parent} thấy thế nào? ${t.Parent} bấm một nút nhé.`), 400);
    return () => {
      clearTimeout(timer);
      stopSpeaking();
    };
  }, [t.parent, t.Parent]);

  const close = () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };

  const send = (answer: Answer) => {
    setStage({ name: 'sending', answer });
    answerCheckin(answer)
      .then(() => {
        setStage({ name: 'done', answer });
        if (answer === 'unwell') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
        say(confirmation(answer, t));
      })
      .catch(() => {
        setStage({ name: 'failed', answer });
        say(`Chưa gửi được, không phải lỗi của ${t.parent} đâu. ${t.Parent} bấm Thử lại nhé.`);
      });
  };

  // Không khoẻ: luôn có nút gọi, kể cả khi chưa gửi được.
  const unwell = stage.name !== 'ask' && stage.answer === 'unwell';
  const callButtons = unwell && (
    <>
      {phone && <BigButton label={`Gọi ${t.child}`} icon="phone" height={Touch.parentMain} fontSize={30} onPress={() => call(phone)} />}
      <BigButton label={`Gọi ${EMERGENCY_NUMBER}`} icon="phone" tone="danger" height={Touch.parent} onPress={() => call(EMERGENCY_NUMBER)} />
    </>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <SonAvatar size={190} mood={stage.name === 'sending' ? 'thinking' : 'idle'} seed={3} />
        {stage.name === 'ask' && (
          <Txt size={FontSize.title} weight="bold" center>
            Hôm nay {t.parent} thấy thế nào?
          </Txt>
        )}
        {stage.name === 'sending' && <LoadingDots />}
        {stage.name === 'done' && (
          <Txt size={FontSize.parentLarge} weight="bold" center color={stage.answer === 'unwell' ? Colors.dangerText : Colors.primary}>
            {confirmation(stage.answer, t)}
          </Txt>
        )}
        {stage.name === 'failed' && (
          <Txt size={FontSize.parentLarge} weight="bold" center>
            Chưa gửi được. {t.Parent} bấm Thử lại nhé.
          </Txt>
        )}
      </View>

      <View style={styles.buttons}>
        {stage.name === 'ask' && (
          <>
            <BigButton label="Khoẻ" icon="checkCircle" height={Touch.parentMain} fontSize={34} onPress={() => send('good')} />
            <BigButton label="Hơi mệt" icon="heart" tone="soft" height={Touch.parentMain} fontSize={30} onPress={() => send('tired')} />
            <BigButton label="Không khoẻ" icon="warning" tone="coral" height={Touch.parentMain} fontSize={30} onPress={() => send('unwell')} />
            <TextLink label="Để sau" color={Colors.textMuted} size={FontSize.sub} center onPress={close} />
          </>
        )}
        {stage.name === 'failed' && (
          <>
            {callButtons}
            <BigButton label="Thử lại" icon="retry" tone={unwell ? 'paper' : 'primary'} height={Touch.parent} onPress={() => send(stage.answer)} />
            <TextLink label="Để sau" color={Colors.textMuted} size={FontSize.sub} center onPress={close} />
          </>
        )}
        {stage.name === 'done' && (
          <>
            {callButtons}
            <BigButton label="Xong" icon="check" tone={unwell ? 'paper' : 'primary'} height={Touch.parent} onPress={close} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  top: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  buttons: { gap: Spacing.three },
});

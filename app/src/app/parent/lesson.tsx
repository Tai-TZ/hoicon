import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/art/framed-avatar';
import { LoadingDots } from '@/components/loading';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useBackHome } from '@/hooks/use-back-home';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import type { Titles } from '@/lib/honorific';
import { lessonDoneStore, scamLessonStore, syncScamLesson } from '@/lib/scam-lesson';
import { say } from '@/lib/speak';
import type { ScamLesson } from '@/types/api';

type Practice = ScamLesson['practice'][number];

/** Lời đáp sau khi chọn: không chấm điểm, chọn khác cũng không nói là sai. */
function verdict(item: Practice, saidScam: boolean, t: Titles): string {
  const answer = item.is_scam ? 'Tin này là lừa đảo.' : 'Tin này bình thường.';
  return `${saidScam === item.is_scam ? 'Đúng rồi.' : `Dễ nhầm lắm ${t.parent} ạ.`} ${answer}`;
}

/**
 * "Chiêu lừa tuần này": đọc một kiểu lừa, rồi tập với vài tin nhắn (có cả tin bình thường), cuối cùng là
 * việc nên làm. Không điểm số; máy chỉ nhớ là tuần này đã xem.
 */
export default function ParentLessonScreen() {
  const t = useTitles();
  const back = useBackHome();
  const lesson = useStore(scamLessonStore);
  const [offline, setOffline] = useState(false);
  // -1: phần đọc; 0..n-1: từng tin tập; n: xong.
  const [step, setStep] = useState(-1);
  const [choice, setChoice] = useState<boolean | null>(null);

  useEffect(() => {
    syncScamLesson().catch(() => setOffline(true));
  }, []);

  const introduced = useRef(false);
  useEffect(() => {
    if (!lesson || introduced.current) return;
    introduced.current = true;
    say(`Chiêu lừa tuần này: ${lesson.scenario.title}. ${lesson.scenario.description}`);
  }, [lesson]);

  if (!lesson) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.center}>
          {offline ? (
            <Txt size={FontSize.parentBody} center>
              Chưa tải được bài tuần này. {t.Parent} mở lại sau nhé.
            </Txt>
          ) : (
            <LoadingDots />
          )}
        </View>
        <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} onPress={back} />
      </SafeAreaView>
    );
  }

  const { scenario, practice } = lesson;
  const item = step >= 0 ? practice[step] : undefined;
  const finished = step >= practice.length;

  const goTo = (next: number) => {
    setChoice(null);
    setStep(next);
    if (next < practice.length) {
      say(`${t.Parent} đọc tin này nhé: ${practice[next].text}. Theo ${t.parent}, tin này là lừa đảo hay bình thường?`);
    } else {
      lessonDoneStore.set(lesson.week);
      say(`${t.Parent} nhớ nhé: ${scenario.advice}`);
    }
  };

  const choose = (saidScam: boolean) => {
    if (!item) return;
    setChoice(saidScam);
    say(`${verdict(item, saidScam, t)} ${item.why}`);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollWithHint contentStyle={styles.content}>
        {step === -1 && (
          <>
            <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
              Chiêu lừa tuần này
            </Txt>
            <Txt size={FontSize.title} weight="bold">
              {scenario.title}
            </Txt>
            <Txt size={FontSize.parentLarge}>{scenario.description}</Txt>
          </>
        )}

        {item && (
          <>
            <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
              Tin tập {step + 1} trên {practice.length}
            </Txt>
            <Card>
              <Txt size={FontSize.parentLarge} weight="semibold">
                “{item.text}”
              </Txt>
            </Card>
            {choice === null ? (
              <Txt size={FontSize.parentLarge} weight="bold">
                Theo {t.parent}, tin này thế nào?
              </Txt>
            ) : (
              <Card color={item.is_scam ? Colors.dangerSoft : Colors.safeSoft}>
                <View style={styles.verdict}>
                  <Icon name={item.is_scam ? 'warning' : 'checkCircle'} size={30} color={item.is_scam ? Colors.dangerText : Colors.safeText} />
                  <Txt size={FontSize.parentLarge} weight="bold" color={item.is_scam ? Colors.dangerText : Colors.safeText} style={styles.flex}>
                    {verdict(item, choice, t)}
                  </Txt>
                </View>
                <Txt size={FontSize.parentBody}>{item.why}</Txt>
              </Card>
            )}
          </>
        )}

        {finished && (
          <View style={styles.done}>
            <SonAvatar size={170} />
            <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
              {t.Parent} nhớ nhé
            </Txt>
            <Txt size={FontSize.heading} weight="bold" center>
              {scenario.advice}
            </Txt>
            <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
              Gặp tin lạ, {t.parent} chụp lại gửi Hỏi Con xem giúp.
            </Txt>
          </View>
        )}
      </ScrollWithHint>

      <View style={styles.buttons}>
        {step === -1 && <BigButton label="Tập nhận ra" icon="shield" height={Touch.parentMain} fontSize={28} onPress={() => goTo(0)} />}
        {item && choice === null && (
          <View style={styles.row}>
            <BigButton label="Lừa đảo" icon="warning" tone="coral" vertical height={Touch.parentMain} style={styles.flex} onPress={() => choose(true)} />
            <BigButton label="Bình thường" icon="check" tone="soft" vertical height={Touch.parentMain} style={styles.flex} onPress={() => choose(false)} />
          </View>
        )}
        {item && choice !== null && (
          <BigButton label={step + 1 < practice.length ? 'Tin tiếp theo' : 'Tiếp tục'} height={Touch.parentMain} fontSize={28} onPress={() => goTo(step + 1)} />
        )}
        <BigButton label={finished ? 'Xong' : 'Quay lại'} icon={finished ? 'check' : 'back'} tone={finished ? 'primary' : 'paper'} height={Touch.parent} onPress={back} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1 },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
});

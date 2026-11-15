import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { SonAvatar } from '@/components/art/framed-avatar';
import { BigButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { say, stopSpeaking } from '@/lib/speak';

/**
 * Hiện một lần sau khi ghép máy, trước khi máy hỏi quyền thông báo: giải thích ngắn
 * vì sao cần cho phép, để bố mẹ không bấm "Không cho phép" vì sợ.
 */
export function NotifyIntro({ onAllow, onLater }: { onAllow: () => void; onLater: () => void }) {
  const t = useTitles();

  useEffect(() => {
    const timer = setTimeout(
      () => say(`${t.Parent} bấm Đồng ý để ${t.child} nhắn được cho ${t.parent}. Khi máy hỏi, ${t.parent} bấm Cho phép nhé.`),
      500,
    );
    return () => clearTimeout(timer);
  }, [t.Parent, t.child, t.parent]);

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <SonAvatar size={170} />
        <Txt size={FontSize.title} weight="bold" center>
          Cho máy báo tin
        </Txt>
        <Txt size={FontSize.parentLarge} center>
          Khi {t.child} trả lời, hoặc đến giờ uống thuốc, máy sẽ kêu và hiện lời nhắc cho {t.parent}.
        </Txt>
        <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
          Khi máy hỏi, {t.parent} bấm “Cho phép” nhé.
        </Txt>
      </View>
      <View style={styles.buttons}>
        <BigButton
          label="Đồng ý"
          icon="bell"
          height={Touch.parentMain}
          fontSize={30}
          onPress={() => {
            stopSpeaking();
            onAllow();
          }}
        />
        <BigButton
          label="Để sau"
          tone="paper"
          height={Touch.parent}
          onPress={() => {
            stopSpeaking();
            onLater();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'space-between', gap: Spacing.three },
  top: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  buttons: { gap: Spacing.three },
});

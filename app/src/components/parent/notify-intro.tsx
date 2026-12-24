import { useEffect } from 'react';

import { SonAvatar } from '@/components/art/framed-avatar';
import { StageLayout } from '@/components/parent/stage-layout';
import { BigButton, Txt } from '@/components/ui';
import { Colors, FontSize, Touch } from '@/constants/theme';
import { useShortScreen } from '@/hooks/use-short-screen';
import { useTitles } from '@/hooks/use-titles';
import { say, stopSpeaking } from '@/lib/speak';

/**
 * Hiện một lần sau khi ghép máy, trước khi máy hỏi quyền thông báo: giải thích ngắn
 * vì sao cần cho phép, để bố mẹ không bấm "Không cho phép" vì sợ.
 */
export function NotifyIntro({ onAllow, onLater }: { onAllow: () => void; onLater: () => void }) {
  const t = useTitles();
  const short = useShortScreen();

  useEffect(() => {
    const timer = setTimeout(
      () => say(`${t.Parent} bấm Đồng ý để ${t.child} nhắn được cho ${t.parent}. Khi máy hỏi, ${t.parent} bấm Cho phép nhé.`),
      500,
    );
    return () => clearTimeout(timer);
  }, [t.Parent, t.child, t.parent]);

  return (
    <StageLayout
      buttons={
        <>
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
        </>
      }>
      <SonAvatar size={short ? 88 : 170} />
      <Txt size={short ? FontSize.heading : FontSize.title} weight="bold" center>
        Cho máy báo tin
      </Txt>
      <Txt size={short ? FontSize.parentBody : FontSize.parentLarge} center>
        Khi {t.child} trả lời, hoặc đến giờ uống thuốc, máy sẽ kêu và hiện lời nhắc cho {t.parent}.
      </Txt>
      <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
        Khi máy hỏi, {t.parent} bấm “Cho phép” nhé.
      </Txt>
    </StageLayout>
  );
}

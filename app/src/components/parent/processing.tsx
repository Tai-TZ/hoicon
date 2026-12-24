import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoadingDots } from '@/components/loading';
import { SonAvatar } from '@/components/art/framed-avatar';
import { StageLayout } from '@/components/parent/stage-layout';
import { BigButton, Txt } from '@/components/ui';
import { Colors, FontSize, frame, Spacing, Touch } from '@/constants/theme';
import { useShortScreen } from '@/hooks/use-short-screen';
import { useTitles } from '@/hooks/use-titles';
import { say } from '@/lib/speak';

const SLOW_AFTER_MS = 15_000;

export function ProcessingView({
  imageUri,
  text,
  onCancel,
  onCall,
}: {
  imageUri?: string;
  text?: string;
  onCancel: () => void;
  /** null khi chưa có số của con. */
  onCall: (() => void) | null;
}) {
  const t = useTitles();
  const short = useShortScreen();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true);
      say(`Mạng hơi chậm, ${t.parent} chờ ${t.child} thêm chút nhé.`);
    }, SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [t.parent, t.child]);

  return (
    <StageLayout
      buttons={
        // Chờ lâu thì cho bố mẹ lối ra, không để kẹt ở màn hình chờ.
        slow && (
          <>
            {onCall && <BigButton label={`Gọi ${t.child}`} icon="phone" tone="paper" height={84} onPress={onCall} />}
            <BigButton label="Thôi, quay lại" icon="back" tone="paper" height={Touch.parent} onPress={onCancel} />
          </>
        )
      }>
      {imageUri ? (
        <View style={[frame, styles.photoFrame, short && styles.photoShort]}>
          <Image source={{ uri: imageUri }} style={styles.photo} contentFit="cover" />
        </View>
      ) : (
        !!text && (
          <View style={[frame, styles.quote]}>
            <Txt size={FontSize.parentLarge} weight="semibold" numberOfLines={short ? 2 : 5}>
              “{text}”
            </Txt>
          </View>
        )
      )}
      <SonAvatar size={short ? 88 : 130} mood="thinking" />
      <Txt size={FontSize.heading} weight="bold" color={Colors.primary} center>
        {t.Child} đang xem giúp {t.parent}
      </Txt>
      <LoadingDots size={14} />
      <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
        {slow ? `Mạng hơi chậm, ${t.parent} chờ thêm chút nhé.` : `${t.Parent} chờ ${t.child} một chút, không cần bấm gì.`}
      </Txt>
    </StageLayout>
  );
}

const styles = StyleSheet.create({
  photoFrame: { width: '58%', aspectRatio: 3 / 4, backgroundColor: Colors.surface },
  photoShort: { width: '36%' },
  photo: { flex: 1, borderRadius: 17 },
  quote: { alignSelf: 'stretch', padding: Spacing.four, backgroundColor: Colors.surface },
});

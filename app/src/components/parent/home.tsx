import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LeaveFamilyLink } from '@/components/parent/leave-link';
import { SonAvatar } from '@/components/son-avatar';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { clock, minutesOf } from '@/lib/format';
import { lastReplyStore, spokenReply } from '@/lib/last-reply';
import { medicationStore, slotsOf } from '@/lib/medications';
import { say } from '@/lib/speak';

// Chỉ chào bằng giọng nói một lần mỗi lần mở app, không lặp lại khi quay về màn hình chính.
let greeted = false;

/** Màn hình chính theo bản mẫu đã chốt: dòng trạng thái nhỏ, nhân vật ở giữa, câu gợi ý nhạt, nút bo tròn. */
export function ParentHome({
  onCamera,
  onLibrary,
  onSpeak,
  onCall,
  onMedications,
}: {
  onCamera: () => void;
  onLibrary: () => void;
  onSpeak: () => void;
  /** null khi chưa có số của con: ẩn nút gọi. */
  onCall: (() => void) | null;
  onMedications: () => void;
}) {
  const t = useTitles();
  const lastReply = useStore(lastReplyStore);
  const meds = useStore(medicationStore);
  const now = useNow();
  const { height } = useWindowDimensions();

  const slots = slotsOf(meds ?? []);
  const nowDate = new Date(now);
  const minutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const nextSlot = slots.find((slot) => minutesOf(slot.time) >= minutes) ?? slots[0];
  // Máy màn hình nhỏ: thu nhân vật lại để các nút không bị đẩy ra khỏi màn hình.
  const avatarSize = height < 760 ? (slots.length ? 150 : 190) : slots.length ? 210 : 250;

  useEffect(() => {
    if (greeted) return;
    greeted = true;
    const timer = setTimeout(() => say(`Chào ${t.parent}. ${t.Parent} cần hỏi gì, cứ bấm nói với ${t.child} nhé.`), 700);
    return () => clearTimeout(timer);
  }, [t.parent, t.Parent, t.child]);

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <Txt size={FontSize.parentBody} color={Colors.hint} center>
          Bấm nói, {t.child} nghe
        </Txt>
        <SonAvatar size={avatarSize} />
        {lastReply ? (
          // Lời con nhắn gần nhất: bố mẹ lỡ đóng thẻ hoặc chưa nghe kịp vẫn xem lại được.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${spokenReply(lastReply, t)}. Bấm để nghe lại`}
            onPress={() => say(spokenReply(lastReply, t))}
            style={styles.replyPress}>
            <Card color={Colors.primarySoft} style={styles.replyCard}>
              <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary}>
                {t.Child} nhắn {t.parent} lúc {clock(lastReply.at)}:
              </Txt>
              <Txt size={FontSize.parentLarge} weight="bold" numberOfLines={3}>
                “{lastReply.text}”
              </Txt>
              <View style={styles.replyHint}>
                <Icon name="speaker" size={22} color={Colors.primary} />
                <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
                  Bấm vào đây để nghe lại
                </Txt>
              </View>
            </Card>
          </Pressable>
        ) : (
          <Txt size={FontSize.heading} weight="semibold" color={Colors.hint} center>
            {t.Parent} cần hỏi gì cứ nói nhé
          </Txt>
        )}
      </View>

      <View style={styles.buttons}>
        <BigButton label={`Nói với ${t.child}`} icon="mic" height={84} fontSize={28} onPress={onSpeak} />
        <BigButton label={`Chụp ảnh cho ${t.child} xem`} icon="camera" tone="soft" height={Touch.parent} fontSize={24} onPress={onCamera} />
        <View style={styles.row}>
          {onCall && <BigButton label={`Gọi ${t.child}`} icon="phone" tone="paper" height={64} fontSize={20} style={styles.half} onPress={onCall} />}
          <BigButton label="Ảnh có sẵn" icon="photo" tone="paper" height={64} fontSize={20} style={styles.half} onPress={onLibrary} />
        </View>
        {nextSlot && (
          <BigButton
            label="Thuốc hôm nay"
            sub={`Lần tới lúc ${nextSlot.time}`}
            icon="pill"
            tone="paper"
            height={Touch.parent}
            fontSize={FontSize.parentBody}
            onPress={onMedications}
          />
        )}
      </View>
      <LeaveFamilyLink />
    </View>
  );
}

const styles = StyleSheet.create({
  replyPress: { alignSelf: 'stretch' },
  replyCard: { padding: Spacing.three, gap: Spacing.one },
  replyHint: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  root: { flex: 1, justifyContent: 'space-between' },
  top: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  half: { flex: 1 },
});

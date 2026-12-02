import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SonAvatar } from '@/components/art/framed-avatar';
import { CallRow } from '@/components/parent/call-tiles';
import { LeaveFamilyLink } from '@/components/parent/leave-link';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { VoiceLabel } from '@/components/voice-label';
import type { IconName } from '@/constants/icons';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { quickCallees } from '@/lib/callees';
import { appointmentStore, contactStore } from '@/lib/family-info';
import { clock } from '@/lib/format';
import { lastReplyStore, spokenReply } from '@/lib/last-reply';
import { medicationStore } from '@/lib/medications';
import { noteStore } from '@/lib/notes';
import { useSession } from '@/lib/session';
import { say, speak, type SpokenVoice } from '@/lib/speak';
import { replyUtterance } from '@/lib/utterances';

// Chỉ chào bằng giọng nói một lần mỗi lần mở app, không lặp lại khi quay về màn hình chính.
let greeted = false;

// Lịch hẹn còn hiện trên màn hình chính tới 2 giờ sau giờ hẹn.
const APPOINTMENT_GRACE_MS = 2 * 60 * 60 * 1000;

export type ParentPlace = 'info' | 'appointments' | 'medications' | 'notes' | 'call' | 'voice';

/**
 * Màn hình chính: việc chính là hỏi bằng giọng nói (Hỏi Con trả lời ngay, kể cả lúc con bận).
 * Bên dưới: chụp ảnh, gọi nhanh tối đa 3 người, và hàng lối phụ (thông tin, lịch hẹn, thuốc, lời dặn).
 */
export function ParentHome({
  onAsk,
  onCamera,
  onLibrary,
  onOpen,
}: {
  onAsk: () => void;
  onCamera: () => void;
  onLibrary: () => void;
  onOpen: (place: ParentPlace) => void;
}) {
  const t = useTitles();
  const { family } = useSession();
  const proposal = family?.voice_proposal ?? null;
  const lastReply = useStore(lastReplyStore);
  const meds = useStore(medicationStore);
  const notes = useStore(noteStore);
  const contacts = useStore(contactStore);
  const appointments = useStore(appointmentStore);
  const now = useNow();
  const { height } = useWindowDimensions();
  // Giọng vừa đọc lại lời con nhắn (nhãn "Giọng con do máy tạo" khi cần).
  const [replyVoice, setReplyVoice] = useState<SpokenVoice | null>(null);

  const callees = quickCallees(t, contacts);
  const upcoming = (appointments ?? []).filter((a) => Date.parse(a.starts_at) > now - APPOINTMENT_GRACE_MS);
  const tools: { place: ParentPlace; label: string; icon: IconName }[] = [
    { place: 'info', label: 'Thông tin', icon: 'person' },
    ...(upcoming.length ? [{ place: 'appointments' as const, label: 'Lịch hẹn', icon: 'clock' as const }] : []),
    ...(meds?.length ? [{ place: 'medications' as const, label: 'Thuốc', icon: 'pill' as const }] : []),
    ...(notes?.length ? [{ place: 'notes' as const, label: 'Lời dặn', icon: 'heart' as const }] : []),
  ];
  // Máy màn hình nhỏ, nhiều hàng nút: thu nhân vật lại để các nút không bị đẩy ra khỏi màn hình.
  const rows = Number(callees.length > 0) + Number(callees.length > 3);
  const avatarSize = Math.max(110, (height < 760 ? 170 : 230) - rows * 30 - (lastReply ? 40 : 0));

  useEffect(() => {
    if (greeted) return;
    greeted = true;
    const timer = setTimeout(() => say(`Chào ${t.parent}. ${t.Parent} cần hỏi gì, cứ bấm Hỏi ${t.child} rồi nói nhé.`), 700);
    return () => clearTimeout(timer);
  }, [t.parent, t.Parent, t.child]);

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <SonAvatar size={avatarSize} />
        {lastReply ? (
          // Lời con nhắn gần nhất: bố mẹ lỡ đóng thẻ hoặc chưa nghe kịp vẫn xem lại được.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${spokenReply(lastReply, t)}. Bấm để nghe lại`}
            onPress={() => speak(replyUtterance(lastReply, t), { onVoice: setReplyVoice })}
            style={styles.replyPress}>
            <Card color={Colors.primarySoft} style={styles.replyCard}>
              <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary}>
                {t.Child} nhắn {t.parent} lúc {clock(lastReply.at)}:
              </Txt>
              <Txt size={FontSize.parentLarge} weight="bold" numberOfLines={3}>
                {lastReply.text ? `“${lastReply.text}”` : `Lời nhắn thoại của ${t.child}`}
              </Txt>
              <View style={styles.replyHint}>
                <Icon name="speaker" size={22} color={Colors.primary} />
                <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
                  Bấm vào đây để nghe lại
                </Txt>
              </View>
              <VoiceLabel voice={replyVoice} t={t} />
            </Card>
          </Pressable>
        ) : (
          <Txt size={FontSize.heading} weight="semibold" color={Colors.textMuted} center>
            {t.Parent} cần hỏi gì cứ nói, {t.child} trả lời ngay
          </Txt>
        )}
      </View>

      <View style={styles.buttons}>
        {proposal && (
          // Con muốn đổi giọng đọc: hỏi bố mẹ ngay trên màn hình chính, bấm vào là nghe thử và đồng ý.
          <BigButton
            label={`${proposal.proposed_by_name} muốn đổi giọng đọc`}
            sub="Bấm để nghe thử"
            icon="voice"
            tone="coral"
            height={Touch.parent + 8}
            fontSize={22}
            onPress={() => onOpen('voice')}
          />
        )}
        <BigButton label={`Hỏi ${t.child}`} icon="mic" height={Touch.parentMain} fontSize={34} onPress={onAsk} />
        <View style={styles.row}>
          <BigButton label="Chụp ảnh" icon="camera" tone="soft" height={64} fontSize={21} style={styles.flex} onPress={onCamera} />
          <BigButton label="Ảnh có sẵn" icon="photo" tone="paper" height={64} fontSize={21} style={styles.flex} onPress={onLibrary} />
        </View>
        <CallRow callees={callees} />
        {callees.length > 3 && (
          <BigButton label="Gọi người khác" icon="phone" tone="paper" height={Touch.min + 8} fontSize={FontSize.parentBody - 2} onPress={() => onOpen('call')} />
        )}
        <View style={styles.row}>
          {tools.map((tool) => (
            <BigButton
              key={tool.place}
              label={tool.label}
              icon={tool.icon}
              tone="paper"
              vertical
              height={Touch.parent}
              fontSize={FontSize.body + 1}
              style={styles.flex}
              onPress={() => onOpen(tool.place)}
            />
          ))}
        </View>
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
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
});

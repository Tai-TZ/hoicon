import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BlobIcon } from '@/components/art/blob-icon';
import { SonAvatar } from '@/components/art/framed-avatar';
import { CallRow } from '@/components/parent/call-tiles';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Icon, Txt, useGuardedPress, useTextScale } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useShortScreen } from '@/hooks/use-short-screen';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { quickCallees } from '@/lib/callees';
import { appointmentStore, contactStore } from '@/lib/family-info';
import { clock, dayLabel, weekdayLabel } from '@/lib/format';
import { lunarLabel } from '@/lib/lunar';
import { medicationStore } from '@/lib/medications';
import { loadRecentReplies, openReplies, recentReplyStore, spokenReply, stillRecent } from '@/lib/recent-replies';
import { lessonDoneStore, scamLessonStore } from '@/lib/scam-lesson';
import { useSession } from '@/lib/session';
import { say } from '@/lib/speak';
import { type NextThing, nextThing } from '@/lib/today';
import { vietnamNow } from '@/lib/vn-time';

// Chỉ chào bằng giọng nói một lần mỗi lần mở app, không lặp lại khi quay về màn hình chính.
let greeted = false;

export type ParentPlace = 'info' | 'appointments' | 'medications' | 'notes' | 'call' | 'voice' | 'pressure' | 'lesson' | 'more';

// Bốn ô luôn ở nguyên một chỗ, có dữ liệu hay chưa: người lớn tuổi nhớ nút theo vị trí.
const TOOLS: readonly { place: ParentPlace; label: string; icon: IconName; seed: number }[] = [
  { place: 'medications', label: 'Thuốc', icon: 'pill', seed: 5 },
  { place: 'pressure', label: 'Huyết áp', icon: 'pressure', seed: 11 },
  { place: 'info', label: 'Thông tin', icon: 'person', seed: 17 },
  { place: 'more', label: 'Xem thêm', icon: 'more', seed: 23 },
];

/**
 * Màn hình chính: việc chính là hỏi bằng giọng nói (Hỏi Con trả lời ngay, kể cả lúc con bận).
 * Bên dưới: chụp ảnh, gọi nhanh tối đa 3 người, bốn ô hay dùng. Việc ít dùng nằm trong "Xem thêm".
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
  const meds = useStore(medicationStore);
  const contacts = useStore(contactStore);
  const appointments = useStore(appointmentStore);
  const lesson = useStore(scamLessonStore);
  const lessonDone = useStore(lessonDoneStore);
  const now = useNow();
  const replies = stillRecent(useStore(recentReplyStore), now);
  const lastReply = replies.length ? replies[0] : null;
  const { height, fontScale } = useWindowDimensions();
  // Chữ con đặt nhân với chữ hệ thống (`Txt` chỉ cho phóng thêm tới 1,15).
  const largeText = useTextScale() * Math.min(fontScale, 1.15) > 1.2;

  const callees = quickCallees(t, contacts);
  const next = nextThing(now, { appointments, meds, lesson, lessonDone });
  const { day } = vietnamNow(now);
  // Có lời con nhắn hoặc chữ đặt to thì thu phần chào lại để các nút vẫn nằm trọn một màn hình. Máy nhỏ hoặc chữ cỡ lớn
  // vẫn không vừa thì trang cuộn được và hiện "Còn nữa", không đè lên nút.
  const compact = lastReply !== null || largeText;
  const short = useShortScreen();
  const avatarSize = compact ? (short ? 56 : 72) : Math.min(150, Math.max(96, height * 0.17));

  useEffect(() => {
    void loadRecentReplies();
  }, []);

  useEffect(() => {
    if (greeted) return;
    greeted = true;
    const timer = setTimeout(() => say(`Chào ${t.parent}. ${t.Parent} cần hỏi gì, cứ bấm Hỏi ${t.child} rồi nói nhé.`), 700);
    return () => clearTimeout(timer);
  }, [t.parent, t.Parent, t.child]);

  return (
    <ScrollWithHint contentStyle={compact ? { ...styles.root, gap: Spacing.two } : styles.root}>
      <View style={styles.hello}>
        <SonAvatar size={avatarSize} />
        <View style={styles.flex}>
          <Txt size={FontSize.sub} weight="bold">
            {weekdayLabel(`${day}T12:00:00+07:00`)}
          </Txt>
          <Txt size={FontSize.sub} color={Colors.textMuted}>
            {lunarLabel(day)}
          </Txt>
          {!compact && (
            <Txt size={FontSize.parentLarge} weight="bold" style={styles.greeting}>
              {t.Parent} cần hỏi gì cứ nói nhé
            </Txt>
          )}
        </View>
      </View>

      {lastReply && (
        // Lời con nhắn gần đây: bố mẹ lỡ đóng thẻ hoặc chưa nghe kịp vẫn mở lại được, đọc đủ cả lời dài.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${spokenReply(lastReply, t)}. ${replies.length > 1 ? `Bấm để xem ${replies.length} lời nhắn` : 'Bấm để nghe lại'}`}
          onPress={() => openReplies(replies)}>
          <Card color={Colors.primarySoft} style={styles.replyCard}>
            <View style={styles.hint}>
              <Txt size={FontSize.sub} weight="semibold" color={Colors.primary} style={styles.flex}>
                {t.Child} nhắn {clock(lastReply.at)}
              </Txt>
              <Icon name="speaker" size={22} color={Colors.primary} />
              <Txt size={FontSize.sub} weight="semibold" color={Colors.primary}>
                {replies.length > 1 ? `Xem ${replies.length} tin` : 'Nghe lại'}
              </Txt>
            </View>
            <Txt size={short ? FontSize.parentBody : FontSize.parentLarge} weight="bold" numberOfLines={2}>
              {lastReply.text ? `“${lastReply.text}”` : `Lời nhắn thoại của ${t.child}`}
            </Txt>
          </Card>
        </Pressable>
      )}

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
        <BigButton label={`Hỏi ${t.child}`} icon="mic" height={compact ? 84 : Touch.parentMain} fontSize={34} onPress={onAsk} />
        <View style={styles.row}>
          <BigButton label="Chụp ảnh" icon="camera" tone="soft" height={64} fontSize={21} style={styles.flex} onPress={onCamera} />
          <BigButton label="Chọn ảnh" icon="photo" tone="soft" height={64} fontSize={21} style={styles.flex} onPress={onLibrary} />
        </View>
        {next && <NextRow next={next} now={now} onPress={() => onOpen(next.place)} />}
        <CallRow callees={callees} />
        <View style={styles.grid}>
          {TOOLS.map((tool) => (
            <ToolTile key={tool.place} {...tool} onPress={() => onOpen(tool.place)} />
          ))}
        </View>
      </View>
    </ScrollWithHint>
  );
}

function nextText(next: NextThing, now: number): string {
  switch (next.place) {
    case 'appointments': {
      const { title, starts_at } = next.appointment;
      return `${clock(starts_at)} ${dayLabel(starts_at, new Date(now)).toLocaleLowerCase('vi')}: ${title}`;
    }
    case 'medications':
      return `${next.time} uống thuốc`;
    default:
      return `Chiêu lừa tuần này: ${next.title}`;
  }
}

const NEXT_ICON: Record<NextThing['place'], IconName> = { appointments: 'calendar', medications: 'clock', lesson: 'shield' };

/** Một dòng nhắc việc gần nhất, bấm vào mở đúng màn hình. */
function NextRow({ next, now, onPress }: { next: NextThing; now: number; onPress: () => void }) {
  const press = useGuardedPress(onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nextText(next, now)}
      onPress={press}
      style={({ pressed }) => [styles.next, pressed && styles.pressed]}>
      <Icon name={NEXT_ICON[next.place]} size={26} color={Colors.warnText} />
      <Txt size={FontSize.parentBody - 2} weight="bold" color={Colors.warnText} numberOfLines={2} style={styles.flex}>
        {nextText(next, now)}
      </Txt>
      <Icon name="chevron" size={18} color={Colors.warnText} />
    </Pressable>
  );
}

function ToolTile({ label, icon, seed, onPress }: { label: string; icon: IconName; seed: number; onPress: () => void }) {
  const press = useGuardedPress(onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <BlobIcon icon={icon} size={40} seed={seed} />
      <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'space-between', gap: Spacing.three, paddingBottom: 0, paddingRight: 0 },
  hello: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  greeting: { marginTop: Spacing.one },
  replyCard: { gap: Spacing.one },
  hint: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  buttons: { gap: Spacing.two + Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.two },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flex: { flex: 1 },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 60,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.card,
    backgroundColor: Colors.warnSoft,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 68,
    paddingHorizontal: Spacing.two + Spacing.one,
    paddingVertical: Spacing.two,
    borderRadius: Radius.card,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
});

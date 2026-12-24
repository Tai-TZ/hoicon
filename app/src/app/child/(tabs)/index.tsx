import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { CheckinChips } from '@/components/child/checkin-status';
import { EventCard, needsAttention } from '@/components/child/event-card';
import { NotifyCard } from '@/components/child/notify-card';
import { Page, TabHeader } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { Card, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { useFamilySettings } from '@/hooks/use-family-settings';
import { useFocusedPolling } from '@/hooks/use-focused-polling';
import { useNow } from '@/hooks/use-now';
import { useReplySender } from '@/hooks/use-reply-sender';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, listEvents } from '@/lib/api';
import { checkinStore, syncCheckins } from '@/lib/checkins';
import { callbackTo, capitalize, parentLabel, whichParent } from '@/lib/honorific';
import { call } from '@/lib/speak';
import type { AskEvent } from '@/types/api';

const POLL_MS = 5000;
type Filter = 'attention' | 'all';

/** Trang đầu mới tải thay cho phần đầu danh sách; các trang cũ hơn đã tải thêm thì giữ lại. */
function merge(fresh: AskEvent[], previous: AskEvent[] | null): AskEvent[] {
  if (!previous?.length || !fresh.length) return fresh;
  const before = new Map(previous.map((e) => [e.id, e]));
  // Tin không đổi thì giữ nguyên đối tượng cũ, để lần tải lại mỗi vài giây không vẽ lại các thẻ.
  const page = fresh.map((e) => {
    const old = before.get(e.id);
    return old && JSON.stringify(old) === JSON.stringify(e) ? old : e;
  });
  const ids = new Set(fresh.map((e) => e.id));
  const oldest = fresh[fresh.length - 1].created_at;
  const merged = [...page, ...previous.filter((e) => !ids.has(e.id) && e.created_at < oldest)];
  return merged.length === previous.length && merged.every((e, i) => e === previous[i]) ? previous : merged;
}

/** Thẻ "Cảnh báo": những gì bố mẹ đã hỏi, cảnh báo cần để ý lên đầu, trả lời một chạm. */
export default function AlertsTab() {
  const router = useRouter();
  const t = useTitles();
  const settings = useFamilySettings();
  const checkins = useStore(checkinStore);
  const now = useNow();

  // Tình trạng hỏi thăm sáng nay: tải khi mở thẻ (thông báo hỏi thăm tới thì layout tải lại).
  useFocusEffect(
    useCallback(() => {
      syncCheckins().catch(() => undefined);
    }, []),
  );
  const [filter, setFilter] = useState<Filter>('attention');
  const [events, setEvents] = useState<AskEvent[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadedMore, setLoadedMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const reply = useReplySender();
  // Cảnh báo Đỏ chưa ai xem đã thấy ở lần tải trước; có cái mới thì rung.
  const knownRed = useRef<Set<string> | null>(null);

  const loadFirst = async () => {
    try {
      const page = await listEvents({ limit: 30 });
      const red = page.events.filter((e) => e.risk === 'red' && !e.seen_at).map((e) => e.id);
      if (knownRed.current && red.some((id) => !knownRed.current?.has(id))) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      }
      knownRed.current = new Set(red);
      setEvents((prev) => merge(page.events, prev));
      if (!loadedMore) setCursor(page.next_cursor);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được tin.'));
    }
  };

  useFocusedPolling(loadFirst, POLL_MS);

  const refresh = () => {
    setRefreshing(true);
    loadFirst().finally(() => setRefreshing(false));
  };

  const loadMore = () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    listEvents({ limit: 30, cursor })
      .then((page) => {
        setLoadedMore(true);
        setCursor(page.next_cursor);
        setEvents((prev) => {
          const ids = new Set((prev ?? []).map((e) => e.id));
          return [...(prev ?? []), ...page.events.filter((e) => !ids.has(e.id))];
        });
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải thêm được.')))
      .finally(() => setLoadingMore(false));
  };

  const all = events ?? [];
  const attention = all.filter(needsAttention);
  const shown = filter === 'attention' ? attention : all;
  const unseenRed = attention.filter((e) => e.risk === 'red' && !e.seen_at).length;
  const unpaired = t.parents.filter((p) => !p.has_device);
  const callback = callbackTo(null, t);
  const name = parentLabel(t);
  const toPair = unpaired.length === 1 ? whichParent(t, unpaired[0].id) : t.parent;
  const showCheckin = settings.checkin_enabled && t.parents.length > 0;

  return (
    <Page
      tab
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <TabHeader
          title="Cảnh báo"
          subtitle={name ? capitalize(name) : undefined}
          right={callback ? <SmallButton label={`Gọi ${callback.label}`} icon="phone" onPress={() => call(callback.phone)} /> : undefined}
        />
      }>
      {/* Cuộn theo danh sách: để đứng yên thì máy nhỏ chỉ còn nửa màn hình cho cảnh báo. */}
      <View style={styles.today}>
        {showCheckin && checkins && <CheckinChips t={t} list={checkins} checkinTime={settings.checkin_time} now={now} />}
        <SmallButton label="Bản tin" icon="calendar" tone="soft" onPress={() => router.push('/child/digest')} />
      </View>

      <NotifyCard t={t} />

      {unpaired.length > 0 && (
        <Card color={Colors.primarySoft}>
          <Txt weight="bold">Bước tiếp theo: ghép máy của {toPair}</Txt>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Tạo mã 6 số rồi nhập trên máy của {toPair}. Mã dùng được 15 phút.
          </Txt>
          {unpaired.map((member) => (
            <SmallButton
              key={member.id}
              label={`Ghép máy của ${whichParent(t, member.id)}`}
              icon="key"
              tone="primary"
              onPress={() => router.push({ pathname: '/child/pair/[memberId]', params: { memberId: member.id } })}
            />
          ))}
        </Card>
      )}

      <View style={styles.filters} accessibilityRole="tablist">
        <FilterButton label={unseenRed ? `Cần xem (${unseenRed})` : 'Cần xem'} active={filter === 'attention'} onPress={() => setFilter('attention')} />
        <FilterButton label={`${t.Parent} đã hỏi`} active={filter === 'all'} onPress={() => setFilter('all')} />
      </View>

      {(error || reply.error) && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {reply.error ?? error}
        </Txt>
      )}

      {events === null && !error && (
        <View style={styles.loading}>
          <LoadingDots />
          <Txt color={Colors.textMuted}>Đang lấy tin của {t.parent}…</Txt>
        </View>
      )}

      {events !== null && shown.length === 0 && (
        <EmptyState
          figure={filter === 'attention' ? 'son' : 'parent'}
          title={filter === 'attention' ? 'Chưa có cảnh báo nào' : `${t.Parent} chưa hỏi gì`}
          body={
            filter === 'attention'
              ? `Khi ${t.parent} gặp tin lừa đảo hay việc cần ${t.child} xem, cảnh báo sẽ hiện ở đây.`
              : `Mọi câu hỏi và ảnh ${t.parent} gửi sẽ hiện ở đây.`
          }
        />
      )}

      {shown.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          t={t}
          sentText={reply.sent[event.id]}
          replying={reply.sending === event.id}
          onOpen={() => router.push({ pathname: '/child/event/[id]', params: { id: event.id } })}
          onReply={(text) => {
            reply.send(event, { text }).catch(() => undefined);
          }}
        />
      ))}

      {cursor && events !== null && (
        <SmallButton label={loadingMore ? 'Đang tải…' : 'Xem tin cũ hơn'} disabled={loadingMore} onPress={loadMore} />
      )}
    </Page>
  );
}

function FilterButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={[styles.filter, active && styles.filterActive]}>
      <Txt weight="bold" color={active ? Colors.white : Colors.text} center numberOfLines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  today: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  loading: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five },
  filters: { flexDirection: 'row', gap: Spacing.two },
  filter: {
    flex: 1,
    minHeight: Touch.min,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  filterActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
});

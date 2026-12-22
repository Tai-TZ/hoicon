import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { LessonCard } from '@/components/child/lesson-card';
import { Page, TabHeader } from '@/components/child/page';
import { ScamCheckBox } from '@/components/child/scam-check';
import { ScamPatternList } from '@/components/child/scam-patterns';
import { EventPhoto } from '@/components/event-photo';
import { LoadingDots } from '@/components/loading';
import { RiskBadge } from '@/components/risk-badge';
import { Card, Chip, SectionTitle, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, getScamLesson, getScamPatterns, listEvents } from '@/lib/api';
import { when } from '@/lib/format';
import type { AskEvent, ScamLesson, ScamPatterns } from '@/types/api';

/** Thẻ "Kho lừa đảo": tra cứu, các tin lừa đảo gia đình đã gặp, và dấu hiệu nhận biết. */
export default function ScamsTab() {
  const router = useRouter();
  const t = useTitles();
  const [history, setHistory] = useState<AskEvent[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [lesson, setLesson] = useState<ScamLesson | null>(null);
  const [patterns, setPatterns] = useState<ScamPatterns | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    const [page, learned, week] = await Promise.allSettled([listEvents({ kind: 'scam', limit: 20 }), getScamPatterns(), getScamLesson()]);
    if (page.status === 'fulfilled') {
      setHistory(page.value.events);
      setCursor(page.value.next_cursor);
      setError(null);
    } else {
      setError(errorMessage(page.reason, 'Chưa tải được.'));
    }
    if (learned.status === 'fulfilled') setPatterns(learned.value);
    if (week.status === 'fulfilled') setLesson(week.value);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined);
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const loadMore = () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    listEvents({ kind: 'scam', limit: 20, cursor })
      .then((page) => {
        setHistory((prev) => [...(prev ?? []), ...page.events]);
        setCursor(page.next_cursor);
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải thêm được.')))
      .finally(() => setLoadingMore(false));
  };

  return (
    <Page tab refreshing={refreshing} onRefresh={refresh} header={<TabHeader seed={19} title="Kho lừa đảo" subtitle="Tra cứu và học cách nhận ra" />}>
      <ScamCheckBox />
      {lesson && <LessonCard lesson={lesson} />}

      <SectionTitle>{`Tin lừa đảo ${t.parent} đã gặp`}</SectionTitle>
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {history === null && !error && <LoadingDots />}
      {history?.length === 0 && (
        <EmptyState seed={19} title="Chưa có tin lừa đảo nào" body={`Khi ${t.parent} gửi tin đáng ngờ, tin đó sẽ được lưu ở đây.`} />
      )}
      {history?.map((event) => (
        <Pressable
          key={event.id}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/child/event/[id]', params: { id: event.id } })}>
          <Card>
            <View style={styles.head}>
              <RiskBadge risk={event.risk} />
              {event.reported && <Chip label="Đã chia sẻ" icon="megaphone" />}
              <Txt size={FontSize.small} color={Colors.textMuted}>
                {when(event.created_at)}
              </Txt>
            </View>
            <Txt weight="bold">{event.title}</Txt>
            {!!event.question_text && (
              <Txt size={FontSize.small} color={Colors.textMuted} numberOfLines={2}>
                “{event.question_text}”
              </Txt>
            )}
            {!!event.image_url && <EventPhoto event={event} height={140} />}
          </Card>
        </Pressable>
      ))}
      {cursor && <SmallButton label={loadingMore ? 'Đang tải…' : 'Xem tin cũ hơn'} disabled={loadingMore} onPress={loadMore} />}

      {patterns && (
        <>
          <SectionTitle>Nhận biết lừa đảo</SectionTitle>
          <ScamPatternList patterns={patterns} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two },
});

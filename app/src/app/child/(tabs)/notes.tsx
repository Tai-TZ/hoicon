import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { Page, TabHeader } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { Card, Chip, Icon, SectionTitle, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage } from '@/lib/api';
import { noteSuggestions, sameQuestion } from '@/lib/note-suggestions';
import { noteStore, syncNotes } from '@/lib/notes';
import type { Note } from '@/types/api';

/**
 * Thẻ "Lời dặn": câu trả lời người con viết sẵn (có thể kèm giọng thật) để Hỏi Con trả lời bố mẹ
 * ngay cả lúc con bận. Có gợi ý câu hay hỏi để bắt đầu.
 */
export default function NotesTab() {
  const router = useRouter();
  const t = useTitles();
  const notes = useStore(noteStore);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      await syncNotes();
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được lời dặn.'));
    }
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

  const open = (params: { id: string; question?: string }) => router.push({ pathname: '/child/note/[id]', params });
  const suggestions = noteSuggestions(t).filter((q) => !notes?.some((note) => sameQuestion(note.question, q)));

  return (
    <Page
      tab
      refreshing={refreshing}
      onRefresh={refresh}
      header={
        <TabHeader
          seed={13}
          title="Lời dặn"
          subtitle={`Hỏi Con trả lời ${t.parent} thay ${t.child} lúc ${t.child} bận`}
          right={<SmallButton label="Thêm" icon="plus" onPress={() => open({ id: 'new' })} />}
        />
      }>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Viết sẵn câu trả lời cho những điều {t.parent} hay hỏi. Khi {t.parent} hỏi gần giống, Hỏi Con trả lời ngay bằng lời của bạn,
        và phát giọng bạn nếu bạn ghi âm.
      </Txt>

      {suggestions.length > 0 && (
        <>
          <SectionTitle>Gợi ý để bắt đầu</SectionTitle>
          <View style={styles.suggestions}>
            {suggestions.map((question) => (
              <Pressable
                key={question}
                accessibilityRole="button"
                onPress={() => open({ id: 'new', question })}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
                <Icon name="plus" size={14} color={Colors.primary} />
                <Txt size={FontSize.small} weight="semibold" color={Colors.primary}>
                  {question}
                </Txt>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <SectionTitle>{`Lời dặn ${t.parent} nghe được`}</SectionTitle>
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {notes === null && !error && <LoadingDots />}
      {notes?.length === 0 && (
        <EmptyState
          title="Chưa có lời dặn nào"
          body={`Bấm một gợi ý ở trên, hoặc khi trả lời câu ${t.parent} hỏi, đánh dấu “Lưu lại để lần sau Hỏi Con tự trả lời”.`}
          seed={13}
        />
      )}
      {notes?.map((note) => (
        <NoteCard key={note.id} note={note} parent={t.parent} onPress={() => open({ id: note.id })} />
      ))}
    </Page>
  );
}

function NoteCard({ note, parent, onPress }: { note: Note; parent: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${note.question}. Bấm để sửa`} onPress={onPress}>
      <Card>
        <View style={styles.head}>
          <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
            {note.question}
          </Txt>
          <Icon name="chevron" size={16} color={Colors.primary} />
        </View>
        <Txt numberOfLines={3}>{note.answer}</Txt>
        <View style={styles.chips}>
          {note.has_audio && <Chip label="Có giọng thật" icon="mic" color={Colors.primary} border={Colors.primary} />}
          {note.use_count > 0 && <Chip label={`Đã trả lời ${parent} ${note.use_count} lần`} icon="check" />}
          {!!note.source_event_id && <Chip label={`Lưu từ câu ${parent} hỏi`} icon="note" />}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: Touch.min - 8,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
  },
  pressed: { opacity: 0.8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flex: { flex: 1 },
});

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/art/empty-state';
import { LoadingDots } from '@/components/loading';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { VoiceLabel } from '@/components/voice-label';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { noteStore, syncNotes } from '@/lib/notes';
import { say, speak, type SpokenVoice, stopSpeaking } from '@/lib/speak';
import { noteUtterance } from '@/lib/utterances';
import type { Note } from '@/types/api';

/**
 * "Lời con dặn" trên máy bố mẹ: những điều con viết sẵn (thuốc, số bác sĩ, cách gọi video…).
 * Chữ to; bấm một lần vào lời dặn nào là nghe lời đó (giọng thật của con nếu con đã ghi).
 */
export default function ParentNotesScreen() {
  const router = useRouter();
  const t = useTitles();
  const notes = useStore(noteStore);
  const [offline, setOffline] = useState(false);
  const [playing, setPlaying] = useState<{ id: string; voice: SpokenVoice | null } | null>(null);

  useEffect(() => {
    syncNotes()
      .then(() => setOffline(false))
      .catch(() => setOffline(true));
    const timer = setTimeout(() => say(`Đây là lời ${t.child} dặn. ${t.Parent} bấm vào lời nào thì máy đọc lời đó.`), 400);
    return () => {
      clearTimeout(timer);
      stopSpeaking();
    };
  }, [t.child, t.Parent]);

  const listen = (note: Note) => {
    setPlaying({ id: note.id, voice: null });
    speak(noteUtterance(note), {
      onVoice: (voice) => setPlaying((p) => (p?.id === note.id ? { id: note.id, voice } : p)),
      onEnd: () => setPlaying((p) => (p?.id === note.id ? null : p)),
    });
  };

  const toggle = (note: Note) => {
    if (playing?.id !== note.id) {
      listen(note);
      return;
    }
    stopSpeaking();
    setPlaying(null);
  };

  const back = () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Txt size={FontSize.title} weight="bold">
        Lời {t.child} dặn
      </Txt>
      <ScrollWithHint>
        {notes === null && !offline && (
          <View style={styles.loading}>
            <LoadingDots />
          </View>
        )}
        {notes === null && offline && (
          <Card>
            <Txt size={FontSize.parentBody}>Chưa tải được. {t.Parent} mở lại sau nhé.</Txt>
          </Card>
        )}
        {notes?.length === 0 && (
          <EmptyState large title={`${t.Child} chưa dặn gì`} body={`Khi ${t.child} viết sẵn câu trả lời, ${t.parent} hỏi là Hỏi Con trả lời ngay.`} />
        )}
        {notes?.map((note) => {
          const active = playing?.id === note.id;
          return (
            <Pressable
              key={note.id}
              accessibilityRole="button"
              accessibilityLabel={`${note.question}. Bấm để nghe`}
              onPress={() => toggle(note)}>
              {({ pressed }) => (
                <Card color={active ? Colors.primarySoft : Colors.surface} style={pressed ? styles.pressed : undefined}>
                  <Txt size={FontSize.parentLarge} weight="bold">
                    {note.question}
                  </Txt>
                  <Txt size={FontSize.parentBody}>{note.answer}</Txt>
                  <View style={styles.hint}>
                    <Icon name={active ? 'speaker' : note.has_audio ? 'mic' : 'speaker'} size={22} color={Colors.primary} />
                    <Txt size={FontSize.sub} weight="semibold" color={Colors.primary} style={styles.flex}>
                      {active ? 'Đang đọc, bấm để dừng' : note.has_audio ? `Bấm để nghe giọng ${t.child}` : 'Bấm để nghe'}
                    </Txt>
                  </View>
                  {active && <VoiceLabel voice={playing?.voice ?? null} t={t} />}
                </Card>
              )}
            </Pressable>
          );
        })}
      </ScrollWithHint>
      <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} onPress={back} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  loading: { alignItems: 'center', paddingVertical: Spacing.five },
  pressed: { opacity: 0.9 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

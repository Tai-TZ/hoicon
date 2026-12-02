import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Page } from '@/components/child/page';
import { Field } from '@/components/form';
import { LoadingDots } from '@/components/loading';
import { BigButton, Card, Icon, SectionTitle, TextLink, Txt } from '@/components/ui';
import { VoiceRecorderBox } from '@/components/voice-recorder';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import { createNote, deleteNote, errorMessage, noteAudioSource, updateNote } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { noteStore, syncNotes } from '@/lib/notes';
import { discardRecording, MESSAGE_MAX_SECONDS, MESSAGE_RECORDING, recordingBase64, RecordingTooLargeError } from '@/lib/recording';
import type { Note, NoteInput } from '@/types/api';

const MAX_QUESTION = 200;
const MAX_ANSWER = 1000;

/**
 * Viết hoặc sửa một lời dặn: câu bố mẹ có thể hỏi, câu con trả lời, và (không bắt buộc) giọng con đọc
 * câu trả lời. `id` = "new" để thêm; `question` (và `answer`) điền sẵn khi bấm một gợi ý. Viết từ gợi ý
 * "hỏi nhiều lần" thì `hintEventIds` là các câu của gợi ý đó (phân cách bằng dấu phẩy), `draftFrom` cho biết
 * bản nháp lấy từ đâu.
 */
export default function NoteEditor() {
  const router = useRouter();
  const t = useTitles();
  const params = useLocalSearchParams<{
    id: string;
    question?: string;
    answer?: string;
    sourceEventId?: string;
    hintEventIds?: string;
    draftFrom?: string;
  }>();
  const isNew = params.id === 'new';
  const [note, setNote] = useState<Note | null>(() => noteStore.get()?.find((n) => n.id === params.id) ?? null);
  const [loading, setLoading] = useState(!isNew && note === null);
  const [question, setQuestion] = useState(note?.question ?? params.question ?? '');
  const [answer, setAnswer] = useState(note?.answer ?? params.answer ?? '');
  const [removeAudio, setRemoveAudio] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useVoiceRecorder(MESSAGE_RECORDING, MESSAGE_MAX_SECONDS);

  // Mở thẳng (chưa có danh sách trong bộ nhớ): tải danh sách rồi tìm.
  useEffect(() => {
    if (!loading) return;
    syncNotes()
      .then((notes) => {
        const found = notes.find((n) => n.id === params.id) ?? null;
        setNote(found);
        setQuestion(found?.question ?? '');
        setAnswer(found?.answer ?? '');
        if (!found) setError('Không tìm thấy lời dặn này. Có thể đã bị xoá.');
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải được lời dặn.')))
      .finally(() => setLoading(false));
  }, [loading, params.id]);

  const valid = question.trim().length > 0 && answer.trim().length > 0;
  const existingAudio = note?.has_audio && !removeAudio ? noteAudioSource(note) : null;

  const save = async () => {
    setShowErrors(true);
    setError(null);
    if (!valid || busy || recorder.recording) return;
    setBusy(true);
    try {
      const input: NoteInput = { question: question.trim(), answer: answer.trim() };
      if (recorder.uri) input.audio_base64 = await recordingBase64(recorder.uri);
      else if (removeAudio) input.remove_audio = true;
      if (isNew) {
        const hintEventIds = params.hintEventIds ? params.hintEventIds.split(',') : [];
        await createNote({ ...input, source_event_id: params.sourceEventId ?? null, hint_event_ids: hintEventIds });
      }
      else await updateNote(params.id, input);
      discardRecording(recorder.uri);
      await syncNotes().catch(() => undefined);
      router.back();
    } catch (e) {
      setError(e instanceof RecordingTooLargeError ? e.message : errorMessage(e, 'Chưa lưu được, thử lại nhé.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Xoá lời dặn này?',
      message: `Hỏi Con sẽ không dùng lời này để trả lời ${t.parent} nữa.`,
      confirmLabel: 'Xoá',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    deleteNote(params.id)
      .then(() => syncNotes().catch(() => undefined))
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa xoá được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (loading) {
    return (
      <Page>
        <View style={styles.center}>
          <LoadingDots />
        </View>
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: isNew ? 'Thêm lời dặn' : 'Sửa lời dặn' }} />
      <Field
        label={`${t.Parent} có thể hỏi`}
        value={question}
        onChangeText={setQuestion}
        placeholder="Ví dụ: Thuốc huyết áp uống lúc nào"
        maxLength={MAX_QUESTION}
        error={showErrors && !question.trim() ? `Viết câu ${t.parent} có thể hỏi.` : null}
      />
      <Field
        label={`${t.Child} trả lời`}
        value={answer}
        onChangeText={setAnswer}
        placeholder={`Viết như đang nói với ${t.parent}`}
        maxLength={MAX_ANSWER}
        multiline
        hint={`${answer.length}/${MAX_ANSWER} ký tự`}
        error={showErrors && !answer.trim() ? 'Viết câu trả lời.' : null}
      />

      {isNew && params.draftFrom === 'assistant' && (
        <Card color={Colors.warnSoft}>
          <View style={styles.row}>
            <Icon name="info" size={18} color={Colors.warnText} />
            <Txt size={FontSize.small} color={Colors.warnText} style={styles.flex}>
              Câu trả lời điền sẵn là lời Hỏi Con đã trả lời {t.parent}. Bạn đọc lại, sửa cho đúng nhà mình rồi hãy lưu.
            </Txt>
          </View>
        </Card>
      )}

      <SectionTitle>Giọng của bạn (không bắt buộc)</SectionTitle>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Đọc câu trả lời bằng giọng mình. {t.Parent} sẽ nghe đúng giọng thật của {t.child}, tối đa 90 giây.
      </Txt>
      <VoiceRecorderBox
        recorder={recorder}
        maxSeconds={MESSAGE_MAX_SECONDS}
        startLabel="Ghi giọng đọc câu trả lời"
        existing={existingAudio}
        onRemoveExisting={() => setRemoveAudio(true)}
      />

      <Card color={Colors.warnSoft}>
        <View style={styles.row}>
          <Icon name="lock" size={18} color={Colors.warnText} />
          <Txt size={FontSize.small} color={Colors.warnText} style={styles.flex}>
            Đừng ghi mật khẩu, mã OTP hay số thẻ ngân hàng vào lời dặn.
          </Txt>
        </View>
      </Card>

      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton
        label={busy ? 'Đang lưu…' : 'Lưu lời dặn'}
        icon="check"
        height={Touch.child + 4}
        fontSize={FontSize.sub}
        disabled={busy || recorder.recording}
        onPress={() => void save()}
      />
      {!isNew && (
        <View style={styles.remove}>
          <TextLink label="Xoá lời dặn này" color={Colors.dangerText} center onPress={() => void remove()} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: Spacing.five },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  remove: { alignItems: 'center', marginTop: Spacing.two },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { QuickReplies } from '@/components/child/quick-replies';
import { CheckRow, Field } from '@/components/form';
import { Card, SmallButton, Txt } from '@/components/ui';
import { VoiceRecorderBox } from '@/components/voice-recorder';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useReplySender } from '@/hooks/use-reply-sender';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import type { Titles } from '@/lib/honorific';
import { MESSAGE_MAX_SECONDS, MESSAGE_RECORDING } from '@/lib/recording';
import type { AskEvent } from '@/types/api';

const MAX_REPLY = 300;

/**
 * Trả lời bố mẹ: câu một chạm, tự viết, hoặc lời nhắn thoại bằng giọng thật. Máy bố mẹ hiện to và đọc
 * (hoặc phát giọng). Câu hỏi có chữ thì lưu được câu trả lời thành lời dặn cho lần sau.
 */
export function ReplyBox({ event, t }: { event: AskEvent; t: Titles }) {
  const reply = useReplySender();
  const recorder = useVoiceRecorder(MESSAGE_RECORDING, MESSAGE_MAX_SECONDS);
  const [text, setText] = useState('');
  const [saveAsNote, setSaveAsNote] = useState(false);
  const sentText = reply.sent[event.id];
  const busy = reply.sending === event.id;
  const canSave = !!event.question_text;
  const typed = text.trim();

  const send = (value: string, withAudio: boolean) => {
    reply
      .send(event, {
        text: value || undefined,
        audioUri: withAudio ? recorder.uri : null,
        // Máy chủ cần câu trả lời có chữ mới lưu được thành lời dặn.
        saveAsNote: canSave && saveAsNote && !!value,
      })
      .then((ok) => {
        if (!ok) return;
        setText('');
        setSaveAsNote(false);
        if (withAudio) recorder.clear();
      })
      .catch(() => undefined);
  };

  return (
    <Card>
      <Txt size={FontSize.sub} weight="bold">
        Nhắn {t.parent}
      </Txt>
      <QuickReplies event={event} t={t} sentText={sentText} disabled={busy} onSend={(value) => send(value, false)} />
      <View style={styles.free}>
        <Field
          label={sentText ? 'Nhắn thêm' : 'Hoặc tự viết'}
          value={text}
          onChangeText={setText}
          placeholder={`Viết cho ${t.parent}…`}
          maxLength={MAX_REPLY}
          multiline
          hint={`${text.length}/${MAX_REPLY} ký tự`}
        />
        <VoiceRecorderBox recorder={recorder} maxSeconds={MESSAGE_MAX_SECONDS} startLabel="Ghi lời nhắn thoại" />
        {canSave && (
          <CheckRow label="Lưu lại để lần sau Hỏi Con tự trả lời" checked={saveAsNote} onChange={setSaveAsNote}>
            <Txt weight="semibold">Lưu lại để lần sau Hỏi Con tự trả lời</Txt>
            <Txt size={FontSize.small} color={Colors.textMuted}>
              {typed
                ? `Lần sau ${t.parent} hỏi “${event.question_text}”, Hỏi Con trả lời ngay bằng câu này${recorder.uri ? ' và giọng bạn vừa ghi' : ''}.`
                : 'Cần viết câu trả lời bằng chữ thì mới lưu được (giọng ghi sẽ đi kèm).'}
            </Txt>
          </CheckRow>
        )}
        <SmallButton
          label={busy ? 'Đang gửi…' : 'Gửi'}
          icon="send"
          tone="primary"
          disabled={busy || recorder.recording || (!typed && !recorder.uri)}
          onPress={() => send(typed, !!recorder.uri)}
        />
      </View>
      {!!reply.error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {reply.error}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  free: { gap: Spacing.two, marginTop: Spacing.two },
});

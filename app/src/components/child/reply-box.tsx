import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { QuickReplies } from '@/components/child/quick-replies';
import { Field } from '@/components/form';
import { Card, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useReplySender } from '@/hooks/use-reply-sender';
import type { Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

const MAX_REPLY = 300;

/** Trả lời bố mẹ: câu một chạm, hoặc tự gõ. Máy bố mẹ hiện to và đọc câu này. */
export function ReplyBox({ event, t }: { event: AskEvent; t: Titles }) {
  const reply = useReplySender();
  const [text, setText] = useState('');
  const sentText = reply.sent[event.id];
  const busy = reply.sending === event.id;

  const send = (value: string) => {
    reply
      .send(event, value)
      .then((ok) => {
        if (ok) setText('');
      })
      .catch(() => undefined);
  };

  return (
    <Card>
      <Txt size={FontSize.sub} weight="bold">
        Nhắn {t.parent}
      </Txt>
      <QuickReplies event={event} t={t} sentText={sentText} disabled={busy} onSend={send} />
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
        <SmallButton label={busy ? 'Đang gửi…' : 'Gửi'} icon="send" tone="primary" disabled={busy || !text.trim()} onPress={() => send(text.trim())} />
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

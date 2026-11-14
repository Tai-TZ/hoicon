import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/form';
import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { errorMessage, sendFeedback } from '@/lib/api';
import type { AskEvent } from '@/types/api';

/** Người con chấm câu trả lời: đúng hay sai. Câu sai được dùng để cải thiện Hỏi Con. */
export function FeedbackBox({ event, onChange }: { event: AskEvent; onChange: (event: AskEvent) => void }) {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = (verdict: 'correct' | 'wrong') => {
    setBusy(true);
    setError(null);
    sendFeedback(event.id, verdict, note.trim())
      .then((next) => {
        onChange(next);
        setWriting(false);
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa gửi được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (event.feedback) {
    return (
      <Card>
        <View style={styles.row}>
          <Icon name={event.feedback === 'correct' ? 'thumbUp' : 'thumbDown'} size={20} color={Colors.primary} />
          <Txt weight="semibold" style={styles.flex}>
            {event.feedback === 'correct' ? 'Bạn đã chấm: Hỏi Con nói đúng.' : 'Bạn đã báo: Hỏi Con nói sai. Cảm ơn bạn.'}
          </Txt>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <Txt size={FontSize.sub} weight="bold">
        Hỏi Con nói đúng không?
      </Txt>
      {writing ? (
        <View style={styles.form}>
          <Field
            label="Sai ở đâu? (không bắt buộc)"
            value={note}
            onChangeText={setNote}
            placeholder="Ví dụ: tin này là của ngân hàng thật"
            maxLength={300}
            multiline
          />
          <View style={styles.row}>
            <SmallButton label="Thôi" style={styles.flex} onPress={() => setWriting(false)} />
            <SmallButton label={busy ? 'Đang gửi…' : 'Gửi báo sai'} tone="primary" disabled={busy} style={styles.flex} onPress={() => submit('wrong')} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <SmallButton label="Đúng" icon="thumbUp" disabled={busy} style={styles.flex} onPress={() => submit('correct')} />
          <SmallButton label="AI nói sai" icon="thumbDown" disabled={busy} style={styles.flex} onPress={() => setWriting(true)} />
        </View>
      )}
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  form: { gap: Spacing.two },
  flex: { flex: 1 },
});

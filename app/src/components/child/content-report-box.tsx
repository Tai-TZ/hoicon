import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { errorMessage, reportContent } from '@/lib/api';
import type { AskEvent, ContentReportReason } from '@/types/api';

/**
 * Báo nội dung có hại hoặc không phù hợp (điều kiện của Google Play cho nội dung do AI tạo). Câu chỉ sai thì
 * đã có "AI nói sai" ở thẻ chấm điểm. Đã có người báo (bố mẹ hoặc bạn) thì chỉ hiện một dòng.
 */
export function ContentReportBox({ event, onChange }: { event: AskEvent; onChange: (event: AskEvent) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = (reason: ContentReportReason) => {
    setBusy(true);
    setError(null);
    reportContent(event.id, reason)
      .then(onChange)
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa gửi được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (event.content_reported) {
    return (
      <Card>
        <View style={styles.row}>
          <Icon name="megaphone" size={20} color={Colors.primary} />
          <Txt weight="semibold" style={styles.flex}>
            Câu trả lời này đã được báo. Người vận hành Hỏi Con sẽ đọc để sửa.
          </Txt>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <Txt size={FontSize.sub} weight="bold">
        Báo nội dung không phù hợp
      </Txt>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Câu trả lời có thể gây hại, hoặc khó nghe? Người vận hành Hỏi Con sẽ đọc câu hỏi và câu trả lời này để sửa.
      </Txt>
      <View style={styles.row}>
        <SmallButton label="Có thể gây hại" icon="warning" disabled={busy} style={styles.flex} onPress={() => send('harmful')} />
        <SmallButton label="Không phù hợp" icon="bellOff" disabled={busy} style={styles.flex} onPress={() => send('offensive')} />
      </View>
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
  flex: { flex: 1 },
});

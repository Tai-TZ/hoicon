import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/form';
import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { INDICATOR_LABEL } from '@/constants/labels';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { errorMessage, reportEvent } from '@/lib/api';
import { capitalize } from '@/lib/honorific';
import type { AskEvent, Indicator } from '@/types/api';

/** Chỉ tin lừa đảo (hoặc cảnh báo Đỏ không phải cấp cứu, đơn thuốc) mới đáng chia sẻ. */
export function canReport(event: Pick<AskEvent, 'kind' | 'risk'>): boolean {
  return event.kind === 'scam' || (event.risk === 'red' && event.kind !== 'emergency' && event.kind !== 'prescription');
}

/**
 * Chia sẻ tin lừa đảo lên kho chung để cảnh báo gia đình khác. Chỉ gửi chữ và các số điện thoại,
 * đường link, số tài khoản trong tin; ảnh không bao giờ được gửi. Tin chỉ có ảnh thì người con gõ lại chữ.
 */
export function ReportBox({ event, onReported }: { event: AskEvent; onReported: () => void }) {
  const [open, setOpen] = useState(false);
  // Ảnh có chữ máy bố mẹ đã đọc: điền sẵn để người con chỉ sửa chỗ đọc sai.
  const [text, setText] = useState((event.image_text ?? '').slice(0, 2000));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [indicators, setIndicators] = useState<Indicator[] | null>(null);
  const needsText = !event.question_text;

  const submit = () => {
    if (needsText && !text.trim()) {
      setError('Gõ lại nội dung tin nhắn trong ảnh trước nhé.');
      return;
    }
    setBusy(true);
    setError(null);
    reportEvent(event.id, { text: needsText ? text.trim() : undefined, note: note.trim() })
      .then((result) => {
        setIndicators(result.indicators);
        onReported();
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa gửi được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (indicators) {
    return (
      <Card color={Colors.primarySoft}>
        <View style={styles.row}>
          <Icon name="checkCircle" size={20} color={Colors.primary} />
          <Txt weight="bold" color={Colors.primary} style={styles.flex}>
            Đã chia sẻ lên cộng đồng. Cảm ơn bạn!
          </Txt>
        </View>
        {indicators.map((item) => (
          <Txt key={`${item.kind}-${item.value}`} size={FontSize.small}>
            {capitalize(INDICATOR_LABEL[item.kind])} {item.value}: {item.reports} gia đình đã báo
          </Txt>
        ))}
      </Card>
    );
  }

  if (event.reported) {
    return (
      <Card>
        <View style={styles.row}>
          <Icon name="megaphone" size={20} color={Colors.primary} />
          <Txt weight="semibold" style={styles.flex}>
            Tin này đã được chia sẻ lên cộng đồng.
          </Txt>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <Txt size={FontSize.sub} weight="bold">
        Báo cáo lên cộng đồng
      </Txt>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Giúp gia đình khác nhận ra tin này. Chỉ chia sẻ chữ trong tin và số điện thoại, đường link, số tài khoản trong đó. Ảnh không
        bao giờ được chia sẻ.
      </Txt>
      {open ? (
        <View style={styles.form}>
          {needsText && (
            <Field
              label="Nội dung tin nhắn trong ảnh"
              value={text}
              onChangeText={setText}
              placeholder="Gõ lại chữ trong ảnh, kể cả số điện thoại hay đường link"
              hint={event.image_text ? 'Chữ máy đọc được trong ảnh, bạn sửa lại chỗ sai nếu có.' : undefined}
              maxLength={2000}
              multiline
            />
          )}
          <Field label="Ghi chú (không bắt buộc)" value={note} onChangeText={setNote} placeholder="Ví dụ: gọi tự xưng công an" maxLength={300} />
          <View style={styles.row}>
            <SmallButton label="Thôi" style={styles.flex} onPress={() => setOpen(false)} />
            <SmallButton label={busy ? 'Đang gửi…' : 'Chia sẻ'} icon="megaphone" tone="primary" disabled={busy} style={styles.flex} onPress={submit} />
          </View>
        </View>
      ) : (
        <SmallButton label="Báo cáo tin này" icon="megaphone" onPress={() => setOpen(true)} />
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

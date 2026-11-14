import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/components/form';
import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { INDICATOR_LABEL } from '@/constants/labels';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { checkScam, errorMessage } from '@/lib/api';
import { fullDate } from '@/lib/format';
import { capitalize } from '@/lib/honorific';
import type { ScamCheck } from '@/types/api';

/** Tra một số điện thoại, đường link hoặc số tài khoản trong kho báo cáo của các gia đình dùng Hỏi Con. */
export function ScamCheckBox() {
  const [value, setValue] = useState('');
  const [result, setResult] = useState<ScamCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = () => {
    const query = value.trim();
    if (!query || busy) return;
    setBusy(true);
    setError(null);
    checkScam(query)
      .then(setResult)
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa tra được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <Field
        label="Tra số điện thoại, đường link, số tài khoản"
        value={value}
        onChangeText={(next) => {
          setValue(next);
          setResult(null);
        }}
        placeholder="Ví dụ: 0912 345 678"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={check}
      />
      <SmallButton label={busy ? 'Đang tra…' : 'Tra'} icon="search" tone="primary" disabled={busy || !value.trim()} onPress={check} />
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {result && <CheckResult result={result} />}
    </Card>
  );
}

function CheckResult({ result }: { result: ScamCheck }) {
  if (result.kind === 'unknown') {
    return (
      <Txt color={Colors.textMuted}>Chưa nhận ra đây là số điện thoại, đường link hay số tài khoản. Kiểm tra lại cách gõ nhé.</Txt>
    );
  }
  const label = INDICATOR_LABEL[result.kind];
  if (result.known) {
    return (
      <View style={[styles.result, styles.danger]}>
        <View style={styles.row}>
          <Icon name="warning" size={22} color={Colors.dangerText} />
          <Txt weight="bold" color={Colors.dangerText} style={styles.flex}>
            {result.reports} gia đình đã báo {label} này là lừa đảo
          </Txt>
        </View>
        {!!result.last_reported_at && (
          <Txt size={FontSize.small} color={Colors.dangerText}>
            Lần báo gần nhất: {fullDate(result.last_reported_at)}
          </Txt>
        )}
      </View>
    );
  }
  return (
    <View style={[styles.result, styles.neutral]}>
      <Txt weight="bold">{capitalize(label)} này chưa bị ai báo.</Txt>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Chưa có báo cáo không có nghĩa là an toàn. Bị đòi chuyển tiền, mã OTP hay cài ứng dụng lạ thì vẫn nên dừng lại hỏi người nhà.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  result: { gap: Spacing.one, padding: Spacing.three, borderRadius: Radius.field },
  danger: { backgroundColor: Colors.dangerSoft },
  neutral: { backgroundColor: Colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

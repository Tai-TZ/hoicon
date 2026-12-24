import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExportButton } from '@/components/child/export-button';
import { Page } from '@/components/child/page';
import { Field } from '@/components/form';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { ApiError, deleteFamily, errorMessage } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useSession } from '@/lib/session';

const CONFIRM_WORD = 'XOÁ';

/** Bỏ dấu và viết thường, để gõ "xoa", "Xoá" hay "XÓA" đều được. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Xoá cả gia đình và mọi dữ liệu: hỏi hai lần (gõ chữ XOÁ, rồi hộp hỏi lại) vì không hoàn tác được.
 */
export default function DeleteFamilyScreen() {
  const t = useTitles();
  const { signOut } = useSession();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = plain(typed) === plain(CONFIRM_WORD);

  const remove = async () => {
    const ok = await confirm({
      title: 'Xoá vĩnh viễn?',
      message: 'Đây là bước cuối. Dữ liệu đã xoá không lấy lại được.',
      confirmLabel: 'Xoá vĩnh viễn',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await deleteFamily();
    } catch (e) {
      // 401: gia đình đã bị xoá từ máy khác, phiên đăng nhập tự xoá.
      if (!(e instanceof ApiError && e.kind === 'unauthorized')) {
        setError(errorMessage(e, 'Chưa xoá được, thử lại nhé.'));
        setBusy(false);
      }
      return;
    }
    await signOut();
  };

  return (
    <Page>
      <Card color={Colors.dangerSoft}>
        <View style={styles.row}>
          <Icon name="warning" size={24} color={Colors.dangerText} />
          <Txt size={FontSize.sub} weight="bold" color={Colors.dangerText} style={styles.flex}>
            Không hoàn tác được
          </Txt>
        </View>
        <Txt>Xoá gia đình sẽ xoá hẳn trên máy chủ:</Txt>
        <Txt>• Mọi câu hỏi, ảnh và câu trả lời của {t.parent}.</Txt>
        <Txt>• Đơn thuốc và lịch nhắc uống thuốc.</Txt>
        <Txt>• Lời nhắn, lời dặn và bản ghi giọng của {t.child}.</Txt>
        <Txt>• Giọng do máy tạo của {t.child}, xoá cả ở dịch vụ tạo giọng.</Txt>
        <Txt>• Tên và số điện thoại của mọi người.</Txt>
        <Txt>Mọi máy trong gia đình, kể cả máy của {t.parent}, sẽ bị đăng xuất.</Txt>
      </Card>
      <Card>
        <Txt weight="semibold">Muốn giữ lại một bản thì tải trước khi xoá.</Txt>
        <ExportButton />
      </Card>
      <Field
        label={`Gõ chữ ${CONFIRM_WORD} để xác nhận`}
        value={typed}
        onChangeText={setTyped}
        placeholder={CONFIRM_WORD}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton
        label={busy ? 'Đang xoá…' : 'Xoá cả gia đình'}
        icon="trash"
        tone="danger"
        height={Touch.child + 4}
        fontSize={FontSize.sub}
        disabled={!ready || busy}
        onPress={() => void remove()}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

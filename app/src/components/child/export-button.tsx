import { useState } from 'react';

import { SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize } from '@/constants/theme';
import { errorMessage } from '@/lib/api';
import { openFamilyExport } from '@/lib/family-export';

/** Tải một bản dữ liệu của gia đình về máy, để giữ lại hoặc in ra đưa bác sĩ. */
export function ExportButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!(await openFamilyExport())) setError('Máy này chưa có ứng dụng mở được tệp. Cài một trình duyệt rồi thử lại nhé.');
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được, thử lại nhé.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SmallButton label={busy ? 'Đang tải…' : 'Tải dữ liệu gia đình'} icon="download" disabled={busy} onPress={() => void open()} />
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Một tệp để giữ lại hoặc in ra, không kèm ảnh và bản ghi âm. Tệp có thông tin sức khoẻ, chỉ gửi cho người bạn tin cậy.
      </Txt>
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
    </>
  );
}

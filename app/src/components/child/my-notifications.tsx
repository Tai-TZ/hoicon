import { StyleSheet, View } from 'react-native';

import { ClockField } from '@/components/clock-field';
import { SwitchRow } from '@/components/form';
import { Card, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useMemberSettingsEditor } from '@/hooks/use-member-settings-editor';
import type { Titles } from '@/lib/honorific';

const DEFAULT_START = '22:00';
const DEFAULT_END = '06:00';

/**
 * Thông báo của tôi: giờ yên lặng (tin không gấp chờ tới hết giờ; cảnh báo Đỏ luôn tới ngay) và bản tin
 * buổi tối. Mỗi lần chỉ gửi phần vừa đổi, nên đổi giờ yên lặng không làm mất cài đặt bản tin và ngược lại.
 */
export function MyNotificationSettings({ t }: { t: Titles }) {
  const { value, update, busy, error } = useMemberSettingsEditor();
  const quietOn = value.quiet_start !== null && value.quiet_end !== null;
  const start = value.quiet_start ?? DEFAULT_START;
  const end = value.quiet_end ?? DEFAULT_END;

  return (
    <Card>
      <SwitchRow
        label="Bản tin buổi tối"
        hint={`Mỗi tối một thông báo: hôm nay ${t.parent} hỏi gì, Hỏi Con trả lời được bao nhiêu, câu nào đang chờ bạn, hỏi thăm sáng nay và lịch hẹn ngày mai.`}
        value={value.digest_enabled}
        onChange={(on) => update({ digest_enabled: on })}
      />
      {value.digest_enabled && <ClockField label="Gửi lúc" value={value.digest_time} onChange={(time) => update({ digest_time: time })} />}

      <View style={styles.divider} />
      <SwitchRow
        label="Giờ yên lặng"
        hint="Trong giờ này, tin không gấp (cần xem lại, máy mới ghép, bố mẹ chưa trả lời hỏi thăm) chờ tới hết giờ mới báo. Cảnh báo Đỏ và “không khoẻ” luôn tới ngay."
        value={quietOn}
        disabled={busy}
        onChange={(on) => update(on ? { quiet_start: start, quiet_end: end } : { quiet_start: null, quiet_end: null })}
      />
      {quietOn && (
        <View style={styles.times}>
          <ClockField label="Từ" value={start} onChange={(time) => update({ quiet_start: time, quiet_end: end })} />
          <ClockField label="Đến" value={end} onChange={(time) => update({ quiet_start: start, quiet_end: time })} />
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
  divider: { height: 1.5, backgroundColor: Colors.line, marginVertical: Spacing.two },
  times: { gap: Spacing.two },
});

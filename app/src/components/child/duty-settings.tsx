import { StyleSheet, View } from 'react-native';

import { OptionGroup, SwitchRow } from '@/components/form';
import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useFamilySettingsEditor } from '@/hooks/use-settings-editor';
import { useNow } from '@/hooks/use-now';
import { orderedChildren } from '@/lib/duty';
import type { Titles } from '@/lib/honorific';
import { useSession } from '@/lib/session';

const HANDOFF = ['15', '30', '60', '120'] as const;

/**
 * Phân công giữa các con: việc không khẩn báo người trực trước, chưa ai xem thì chuyển người tiếp theo.
 * Chỉ hiện khi gia đình có từ hai người con.
 */
export function DutySettings({ t }: { t: Titles }) {
  const { members } = useSession();
  const { value, update, error } = useFamilySettingsEditor();
  const now = useNow();
  const children = members.filter((m) => m.role === 'child');
  if (children.length < 2) return null;

  // Thứ tự đang lưu (không xoay theo tuần), để sắp xếp.
  const order = orderedChildren({ ...value, duty_rotate_weekly: false }, members);
  const onDuty = orderedChildren(value, members, now)[0];

  const move = (index: number, by: -1 | 1) => {
    const next = order.map((m) => m.id);
    [next[index], next[index + by]] = [next[index + by], next[index]];
    update({ duty_order: next });
  };

  return (
    <Card>
      <SwitchRow
        label="Báo lần lượt từng người"
        hint={`Việc không khẩn báo người trực trước. Chưa ai xem sau ${value.handoff_minutes} phút thì Hỏi Con chuyển cho người tiếp theo. Cảnh báo Đỏ luôn báo mọi người cùng lúc.`}
        value={value.duty_enabled}
        onChange={(on) => update({ duty_enabled: on })}
      />
      {value.duty_enabled && (
        <>
          {onDuty && (
            <View style={styles.duty}>
              <Icon name="shield" size={18} color={Colors.primary} />
              <Txt weight="bold" style={styles.flex}>
                {value.duty_rotate_weekly ? 'Tuần này' : 'Người trực'}: {onDuty.display_name}
              </Txt>
            </View>
          )}
          <Txt weight="semibold">Thứ tự báo</Txt>
          {order.map((child, i) => (
            <View key={child.id} style={styles.row}>
              <Txt style={styles.flex}>
                {i + 1}. {child.display_name}
              </Txt>
              <SmallButton label="Lên" icon="arrowUp" disabled={i === 0} onPress={() => move(i, -1)} />
              <SmallButton label="Xuống" icon="arrowDown" disabled={i === order.length - 1} onPress={() => move(i, 1)} />
            </View>
          ))}
          <SwitchRow
            label="Đổi người trực mỗi tuần"
            hint="Thứ Hai hằng tuần, người trực chuyển sang người kế tiếp trong danh sách."
            value={value.duty_rotate_weekly}
            onChange={(on) => update({ duty_rotate_weekly: on })}
          />
          <OptionGroup
            label="Chưa ai xem thì chuyển sau"
            options={HANDOFF}
            value={String(value.handoff_minutes) as (typeof HANDOFF)[number]}
            onChange={(minutes) => update({ handoff_minutes: Number(minutes) })}
            format={(minutes) => (minutes === '60' ? '1 giờ' : minutes === '120' ? '2 giờ' : `${minutes} phút`)}
          />
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Ai nhận việc thì bấm “Tôi nhận việc này” trong cảnh báo, để mọi người biết đã có người lo cho {t.parent}.
          </Txt>
        </>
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
  duty: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: Radius.field, backgroundColor: Colors.primarySoft },
  flex: { flex: 1 },
});

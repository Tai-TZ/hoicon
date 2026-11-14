import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Field } from '@/components/form';
import { Card, Chip, Icon, SmallButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { normalizeTime } from '@/lib/format';
import { uuid } from '@/lib/uuid';
import type { PrescriptionItem } from '@/types/api';

const MAX_TIMES = 6;

/** Một thuốc đang sửa trong form. `key` chỉ dùng trên máy để React phân biệt các dòng. */
export interface ItemDraft {
  key: string;
  drug: string;
  dose: string;
  times: string[];
  note: string;
  needsReview: boolean;
}

export function emptyItem(): ItemDraft {
  return { key: uuid(), drug: '', dose: '', times: [], note: '', needsReview: false };
}

export function draftOf(item: PrescriptionItem): ItemDraft {
  return { key: item.id || uuid(), drug: item.drug, dose: item.dose, times: [...item.times].sort(), note: item.note, needsReview: item.needs_review };
}

const PRESETS = [
  { label: 'Sáng', time: '07:00' },
  { label: 'Trưa', time: '12:00' },
  { label: 'Chiều', time: '17:00' },
  { label: 'Tối', time: '20:00' },
] as const;

/** Chọn giờ uống: bốn mốc hay dùng bấm một chạm, hoặc gõ giờ khác ("7h30", "2130"). */
function TimePicker({ times, onChange }: { times: string[]; onChange: (times: string[]) => void }) {
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);
  const full = times.length >= MAX_TIMES;

  const add = (time: string) => onChange([...new Set([...times, time])].sort());
  const remove = (time: string) => onChange(times.filter((t) => t !== time));

  const addCustom = () => {
    const time = normalizeTime(custom);
    if (!time) {
      setError('Giờ chưa đúng. Gõ kiểu 7:30 hoặc 21:00.');
      return;
    }
    if (full && !times.includes(time)) {
      setError(`Tối đa ${MAX_TIMES} lần uống một ngày.`);
      return;
    }
    setError(null);
    setCustom('');
    add(time);
  };

  return (
    <View style={styles.picker}>
      <Txt weight="semibold">Giờ uống</Txt>
      <View style={styles.presets}>
        {PRESETS.map((preset) => {
          const active = times.includes(preset.time);
          return (
            <Pressable
              key={preset.time}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              disabled={!active && full}
              onPress={() => (active ? remove(preset.time) : add(preset.time))}
              style={[styles.preset, active && styles.presetActive]}>
              <Txt size={FontSize.small} weight="bold" color={active ? Colors.white : Colors.text} center>
                {preset.label}
              </Txt>
              <Txt size={FontSize.small} color={active ? Colors.white : Colors.textMuted} center>
                {preset.time}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {times.length > 0 && (
        <View style={styles.selected}>
          {times.map((time) => (
            <Pressable key={time} accessibilityRole="button" accessibilityLabel={`Bỏ giờ ${time}`} onPress={() => remove(time)}>
              <Chip label={`${time}  ✕`} color={Colors.primary} border={Colors.primary} size={FontSize.body} />
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.customRow}>
        <View style={styles.flex}>
          <Field
            label="Giờ khác"
            value={custom}
            onChangeText={(value) => {
              setCustom(value);
              setError(null);
            }}
            placeholder="Ví dụ: 21:30"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            returnKeyType="done"
            onSubmitEditing={addCustom}
            error={error}
          />
        </View>
        <SmallButton label="Thêm giờ" icon="plus" disabled={!custom.trim()} style={styles.addTime} onPress={addCustom} />
      </View>
      {times.length === 0 && (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Không chọn giờ thì máy không nhắc thuốc này (ví dụ thuốc chỉ uống khi đau).
        </Txt>
      )}
    </View>
  );
}

/** Một thuốc trong đơn: tên, liều, giờ uống, ghi chú. */
export function ItemEditor({
  item,
  index,
  showErrors,
  onChange,
  onRemove,
}: {
  item: ItemDraft;
  index: number;
  showErrors: boolean;
  onChange: (item: ItemDraft) => void;
  onRemove: (() => void) | null;
}) {
  return (
    <Card color={item.needsReview ? Colors.warnSoft : Colors.surface}>
      <View style={styles.head}>
        <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
          Thuốc {index + 1}
        </Txt>
        {onRemove && <TextLink label="Bỏ thuốc này" color={Colors.dangerText} size={FontSize.small} onPress={onRemove} />}
      </View>
      {item.needsReview && (
        <View style={styles.head}>
          <Icon name="warning" size={18} color={Colors.warnText} />
          <Txt size={FontSize.small} color={Colors.warnText} style={styles.flex}>
            Hỏi Con chưa chắc thuốc này. Đối chiếu với đơn hoặc vỏ thuốc rồi lưu lại.
          </Txt>
        </View>
      )}
      <Field
        label="Tên thuốc"
        value={item.drug}
        onChangeText={(drug) => onChange({ ...item, drug })}
        placeholder="Ví dụ: Amlodipin"
        maxLength={200}
        error={showErrors && !item.drug.trim() ? 'Nhập tên thuốc.' : null}
      />
      <Field label="Liều mỗi lần" value={item.dose} onChangeText={(dose) => onChange({ ...item, dose })} placeholder="Ví dụ: 5mg, 1 viên" maxLength={100} />
      <TimePicker times={item.times} onChange={(times) => onChange({ ...item, times })} />
      <Field
        label="Ghi chú"
        value={item.note}
        onChangeText={(note) => onChange({ ...item, note })}
        placeholder="Ví dụ: uống sau ăn"
        maxLength={300}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  picker: { gap: Spacing.two },
  presets: { flexDirection: 'row', gap: Spacing.two },
  preset: {
    flex: 1,
    minHeight: Touch.child,
    justifyContent: 'center',
    paddingVertical: Spacing.one,
    borderRadius: Radius.field,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  presetActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  selected: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  customRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  addTime: { marginTop: 26 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { HIGH_AT_HOME, LEVEL_LABEL } from '@/lib/blood-pressure';
import { shortDate, when } from '@/lib/format';
import type { BloodPressureEntry } from '@/types/api';

const HEIGHT = 190;
const AXIS_WIDTH = 34;
const BAR = 8;
const MARK_HEIGHT = 20;
// Nhiều hơn thì các cột dính vào nhau trên màn hình điện thoại; danh sách bên dưới vẫn có đủ.
const MAX_BARS = 20;

/**
 * Mỗi lần đo là một vạch đứng nối số dưới với số trên, cũ bên trái. Hai đường ngang là mốc "cao" khi đo ở nhà.
 * Chạm một vạch để đọc số. Bảng số đầy đủ là danh sách bên dưới biểu đồ.
 */
export function PressureChart({ entries }: { entries: readonly BloodPressureEntry[] }) {
  const shown = entries.slice(0, MAX_BARS).reverse();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = shown.find((e) => e.id === selectedId) ?? shown[shown.length - 1];

  const low = Math.min(60, ...shown.map((e) => e.reading.diastolic)) - 10;
  const high = Math.max(150, ...shown.map((e) => e.reading.systolic)) + 22;
  const y = (value: number) => ((high - value) / (high - low)) * HEIGHT;

  return (
    <View style={styles.root}>
      <View style={styles.selected}>
        <Txt size={FontSize.heading} weight="bold">
          {selected.reading.systolic}/{selected.reading.diastolic}
        </Txt>
        <View style={styles.flex}>
          <Txt size={FontSize.small} weight="semibold">
            {LEVEL_LABEL[selected.level]}
            {selected.reading.pulse !== null ? `, nhịp tim ${selected.reading.pulse}` : ''}
          </Txt>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {when(selected.measured_at)}
          </Txt>
        </View>
      </View>

      <View style={styles.plot}>
        {[HIGH_AT_HOME.systolic, HIGH_AT_HOME.diastolic].map((value) => (
          <View key={value} style={[styles.mark, { top: y(value) - MARK_HEIGHT / 2 }]} pointerEvents="none">
            <Txt size={FontSize.small} color={Colors.textMuted} style={styles.markLabel}>
              {value}
            </Txt>
            <View style={styles.line} />
          </View>
        ))}
        <View style={styles.bars}>
          {shown.map((entry) => {
            const { systolic, diastolic } = entry.reading;
            const urgent = entry.level === 'very_high';
            return (
              <Pressable
                key={entry.id}
                accessibilityRole="button"
                accessibilityLabel={`${when(entry.measured_at)}: ${systolic} trên ${diastolic}, ${LEVEL_LABEL[entry.level]}`}
                onPress={() => setSelectedId(entry.id)}
                style={styles.hit}>
                {urgent && (
                  <View style={[styles.flag, { top: y(systolic) - 18 }]}>
                    <Icon name="warning" size={13} color={Colors.danger} />
                  </View>
                )}
                <View
                  style={[
                    styles.bar,
                    { top: y(systolic), height: Math.max(BAR, y(diastolic) - y(systolic)) },
                    urgent && styles.barUrgent,
                    entry.id !== selected.id && styles.barQuiet,
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.dates}>
        <Txt size={FontSize.small} color={Colors.textMuted}>
          {shortDate(shown[0].measured_at)}
        </Txt>
        {shown.length > 1 && (
          <Txt size={FontSize.small} color={Colors.textMuted}>
            {shortDate(shown[shown.length - 1].measured_at)}
          </Txt>
        )}
      </View>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Hai đường ngang là mốc {HIGH_AT_HOME.systolic}/{HIGH_AT_HOME.diastolic}: từ đây được coi là cao khi đo ở nhà.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.two },
  selected: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  plot: { height: HEIGHT },
  mark: { position: 'absolute', left: 0, right: 0, height: MARK_HEIGHT, flexDirection: 'row', alignItems: 'center' },
  markLabel: { width: AXIS_WIDTH },
  line: { flex: 1, height: 1, backgroundColor: Colors.hint },
  bars: { position: 'absolute', top: 0, bottom: 0, left: AXIS_WIDTH, right: 0, flexDirection: 'row', justifyContent: 'space-around' },
  hit: { flex: 1, maxWidth: 44, alignItems: 'center' },
  flag: { position: 'absolute' },
  bar: { position: 'absolute', width: BAR, borderRadius: BAR / 2, backgroundColor: Colors.primary },
  barUrgent: { backgroundColor: Colors.danger },
  barQuiet: { opacity: 0.55 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: AXIS_WIDTH },
});

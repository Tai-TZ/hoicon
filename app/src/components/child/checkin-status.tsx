import { StyleSheet, View } from 'react-native';

import { Chip, Txt } from '@/components/ui';
import { Colors, FontSize, Riso, Spacing } from '@/constants/theme';
import { CHECKIN_DAYS, CHECKIN_LABEL } from '@/lib/checkins';
import { minutesOf } from '@/lib/format';
import { capitalize, whichParent, type Titles } from '@/lib/honorific';
import { dayBefore, vietnamNow } from '@/lib/vn-time';
import type { Checkin, CheckinStatus, Member } from '@/types/api';

/** Màu theo tình trạng: khoẻ xanh ngọc, hơi mệt cam đất, không khoẻ đỏ, chưa trả lời xám nhạt. */
const STATUS_COLOR: Record<CheckinStatus, string> = {
  good: Colors.primary,
  tired: Colors.warn,
  unwell: Colors.danger,
  missed: Colors.hint,
};

function who(t: Titles, parent: Member): string {
  const name = whichParent(t, parent.id);
  return t.parents.length > 1 ? capitalize(name) : `Sáng nay ${name}`;
}

/**
 * Tình trạng hỏi thăm hôm nay của từng người bố mẹ, đặt ở đầu thẻ Cảnh báo:
 * "Sáng nay mẹ: Khoẻ" / "Chưa trả lời" / "Không khoẻ" (màu đỏ).
 */
export function CheckinChips({ t, list, checkinTime, now }: { t: Titles; list: readonly Checkin[]; checkinTime: string; now: number }) {
  const { day, minutes } = vietnamNow(now);
  const beforeTime = minutes < minutesOf(checkinTime);
  return (
    <View style={styles.chips}>
      {t.parents.map((parent) => {
        const row = list.find((c) => c.member_id === parent.id && c.day === day);
        if (!row) {
          return (
            <Chip
              key={parent.id}
              label={`${who(t, parent)}: ${beforeTime ? `chưa tới ${checkinTime}` : 'chưa trả lời'}`}
              icon="clock"
              color={Colors.textMuted}
            />
          );
        }
        if (row.status === 'unwell') {
          return (
            <Chip
              key={parent.id}
              label={`${who(t, parent)}: ${CHECKIN_LABEL.unwell}`}
              icon="warning"
              color={Colors.white}
              bg={Colors.danger}
              border={Colors.danger}
            />
          );
        }
        return (
          <Chip
            key={parent.id}
            label={`${who(t, parent)}: ${CHECKIN_LABEL[row.status]}`}
            icon={row.status === 'good' ? 'checkCircle' : 'heart'}
            color={row.status === 'missed' ? Colors.textMuted : STATUS_COLOR[row.status]}
            border={row.status === 'missed' ? Colors.line : STATUS_COLOR[row.status]}
          />
        );
      })}
    </View>
  );
}

/** Cho trình đọc màn hình: ngày mới nhất trước, bỏ các ngày trống ("Hôm nay: Khoẻ, 22/12: Hơi mệt"). */
function spokenDays(days: readonly string[], byDay: ReadonlyMap<string, CheckinStatus>, today: string): string {
  const answered = days.flatMap((day) => {
    const status = byDay.get(day);
    if (!status) return [];
    const [, month, date] = day.split('-').map(Number);
    return [`${day === today ? 'Hôm nay' : `${date}/${month}`}: ${CHECKIN_LABEL[status]}`];
  });
  return answered.length ? answered.reverse().join(', ') : `Chưa có ngày nào trong ${CHECKIN_DAYS} ngày qua`;
}

/** Dải 14 chấm cho mỗi người bố mẹ: mỗi ngày một chấm, cũ bên trái, hôm nay bên phải (viền mực). */
export function CheckinStrip({ t, list, now }: { t: Titles; list: readonly Checkin[]; now: number }) {
  const { day: today } = vietnamNow(now);
  const days = Array.from({ length: CHECKIN_DAYS }, (_, i) => dayBefore(today, CHECKIN_DAYS - 1 - i));
  return (
    <View style={styles.strip}>
      {t.parents.map((parent) => {
        const byDay = new Map(list.filter((c) => c.member_id === parent.id).map((c) => [c.day, c.status]));
        const summary = spokenDays(days, byDay, today);
        return (
          <View key={parent.id} style={styles.parentRow} accessible accessibilityLabel={`${capitalize(whichParent(t, parent.id))}. ${summary}`}>
            {t.parents.length > 1 && (
              <Txt size={FontSize.small} weight="semibold">
                {capitalize(whichParent(t, parent.id))}
              </Txt>
            )}
            <View style={styles.dots}>
              {days.map((d) => {
                const status = byDay.get(d);
                const filled = status && status !== 'missed';
                return (
                  <View
                    key={d}
                    style={[
                      styles.dot,
                      filled ? { backgroundColor: STATUS_COLOR[status], borderColor: STATUS_COLOR[status] } : null,
                      status === 'missed' && styles.missed,
                      d === today && styles.today,
                    ]}
                  />
                );
              })}
            </View>
          </View>
        );
      })}
      <View style={styles.legend}>
        {(['good', 'tired', 'unwell', 'missed'] as const).map((status) => (
          <View key={status} style={styles.legendItem}>
            <View style={[styles.legendDot, status === 'missed' ? styles.missed : { backgroundColor: STATUS_COLOR[status] }]} />
            <Txt size={FontSize.small} color={Colors.textMuted}>
              {CHECKIN_LABEL[status]}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

const DOT = 16;

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  strip: { gap: Spacing.three },
  parentRow: { gap: Spacing.one },
  dots: { flexDirection: 'row', justifyContent: 'space-between' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 1.5, borderColor: Colors.line },
  missed: { borderColor: Colors.hint, borderStyle: 'dashed' },
  today: { borderColor: Riso.ink, borderWidth: Riso.outline },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  legendDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.line },
});

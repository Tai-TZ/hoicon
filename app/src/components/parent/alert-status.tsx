import { StyleSheet, View } from 'react-native';

import { LoadingDots } from '@/components/loading';
import { Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { clock } from '@/lib/format';
import { childLabel, type Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

/**
 * Trạng thái báo con, nói đúng sự thật: chỉ nói "đã báo" khi máy chủ gửi được,
 * nói "đã xem" khi con đã mở, và bảo bố mẹ gọi điện khi không báo được.
 */
export function AlertStatusCard({ event, t, canCall }: { event: AskEvent; t: Titles; canCall: boolean }) {
  switch (event.alert_status) {
    case 'pending':
      return (
        <Card color={Colors.surface}>
          <View style={styles.row}>
            <LoadingDots size={10} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary} style={styles.text}>
              Đang báo cho {t.child}…
            </Txt>
          </View>
        </Card>
      );
    case 'delivered':
      return (
        <Card color={Colors.primarySoft}>
          <View style={styles.row}>
            <Icon name="checkCircle" size={30} color={Colors.primary} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary} style={styles.text}>
              Đã báo cho {t.child}. {t.Parent} chờ {t.child} trả lời nhé.
            </Txt>
          </View>
        </Card>
      );
    case 'seen':
      return (
        <Card color={Colors.primarySoft}>
          <View style={styles.row}>
            <Icon name="eye" size={30} color={Colors.primary} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.primary} style={styles.text}>
              {childLabel(t, event.seen_by)} đã xem{event.seen_at ? ` lúc ${clock(event.seen_at)}` : ''}. {t.Parent} chờ {t.child} trả lời
              nhé.
            </Txt>
          </View>
        </Card>
      );
    case 'failed':
      return (
        <Card color={Colors.warnSoft}>
          <View style={styles.row}>
            <Icon name="warning" size={30} color={Colors.warnText} />
            <Txt size={FontSize.parentBody} weight="bold" color={Colors.warnText} style={styles.text}>
              Chưa báo được cho {t.child}. {canCall ? `${t.Parent} bấm Gọi ${t.child} nhé.` : `${t.Parent} gọi điện cho ${t.child} nhé.`}
            </Txt>
          </View>
        </Card>
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
});

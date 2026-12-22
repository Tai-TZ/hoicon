import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import type { ScamLesson } from '@/types/api';

/** Chiêu lừa tuần này trên máy con: cùng bài bố mẹ đang thấy, để có chuyện mà hỏi nhau. */
export function LessonCard({ lesson }: { lesson: ScamLesson }) {
  const t = useTitles();
  const [open, setOpen] = useState(false);
  const { scenario, practice } = lesson;
  return (
    <Card color={Colors.warnSoft}>
      <Txt size={FontSize.small} weight="semibold" color={Colors.warnText}>
        Chiêu lừa tuần này
      </Txt>
      <Txt size={FontSize.sub} weight="bold">
        {scenario.title}
      </Txt>
      <Txt size={FontSize.body}>{scenario.description}</Txt>
      <Txt size={FontSize.body} weight="semibold">
        {scenario.advice}
      </Txt>
      {open &&
        practice.map((item) => (
          <View key={item.text} style={styles.item}>
            <Icon name={item.is_scam ? 'warning' : 'checkCircle'} size={20} color={item.is_scam ? Colors.danger : Colors.safe} />
            <View style={styles.flex}>
              <Txt>“{item.text}”</Txt>
              <Txt size={FontSize.small} color={Colors.textMuted}>
                {item.is_scam ? 'Lừa đảo.' : 'Bình thường.'} {item.why}
              </Txt>
            </View>
          </View>
        ))}
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Máy của {t.parent} cũng có bài này, kèm mấy tin để tập nhận ra.
      </Txt>
      <SmallButton label={open ? 'Thu gọn' : `Xem tin ${t.parent} đang tập`} onPress={() => setOpen((o) => !o)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.two },
  flex: { flex: 1, gap: Spacing.half },
});

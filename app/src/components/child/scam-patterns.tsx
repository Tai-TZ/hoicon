import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import type { ScamPatterns, ScamScenario } from '@/types/api';

/** Dấu hiệu lừa đảo và các kiểu lừa hay gặp, để người con đọc rồi dặn bố mẹ. */
export function ScamPatternList({ patterns }: { patterns: ScamPatterns }) {
  return (
    <>
      {patterns.signs.length > 0 && (
        <Card>
          <Txt size={FontSize.sub} weight="bold">
            Dấu hiệu lừa đảo
          </Txt>
          {patterns.signs.map((sign) => (
            <View key={sign.key} style={styles.sign}>
              <Icon name="warning" size={18} color={Colors.warn} />
              <View style={styles.flex}>
                <Txt weight="bold">{sign.label}</Txt>
                <Txt size={FontSize.small} color={Colors.textMuted}>
                  {sign.description}
                </Txt>
              </View>
            </View>
          ))}
        </Card>
      )}
      {patterns.scenarios.map((scenario) => (
        <ScenarioCard key={scenario.key} scenario={scenario} />
      ))}
    </>
  );
}

function ScenarioCard({ scenario }: { scenario: ScamScenario }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)}>
      <Card>
        <View style={styles.sign}>
          <Txt weight="bold" style={styles.flex}>
            {scenario.title}
          </Txt>
          <Icon name="chevron" size={16} color={Colors.primary} />
        </View>
        <Txt size={FontSize.small} color={Colors.textMuted} numberOfLines={open ? undefined : 2}>
          {scenario.description}
        </Txt>
        {open && (
          <>
            <View style={styles.advice}>
              <Txt size={FontSize.small} weight="bold" color={Colors.primary}>
                Nên làm gì
              </Txt>
              <Txt size={FontSize.small}>{scenario.advice}</Txt>
            </View>
            {scenario.examples.map((example) => (
              <Txt key={example} size={FontSize.small} color={Colors.textMuted} style={styles.example}>
                “{example}”
              </Txt>
            ))}
          </>
        )}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sign: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  flex: { flex: 1 },
  advice: { gap: Spacing.half, padding: Spacing.two, borderRadius: Radius.field, backgroundColor: Colors.primarySoft },
  example: { fontStyle: 'italic' },
});

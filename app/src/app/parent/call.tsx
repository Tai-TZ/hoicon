import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { allCallees } from '@/lib/callees';
import { contactStore } from '@/lib/family-info';
import { prettyPhone } from '@/lib/format';
import { call } from '@/lib/speak';

/** "Gọi người khác": mọi người trong danh bạ tin cậy, mỗi người một nút to; cuối cùng là cấp cứu 115. */
export default function ParentCallScreen() {
  const router = useRouter();
  const t = useTitles();
  const contacts = useStore(contactStore);
  const people = allCallees(t, contacts);

  return (
    <SafeAreaView style={styles.screen}>
      <Txt size={FontSize.title} weight="bold">
        Gọi ai?
      </Txt>
      <ScrollWithHint>
        {people.map((person) => (
          <BigButton
            key={person.key}
            label={`Gọi ${person.name}`}
            sub={[person.relation, prettyPhone(person.phone)].filter(Boolean).join(' · ')}
            icon="phone"
            tone="paper"
            height={Touch.parent + 8}
            onPress={() => call(person.phone)}
          />
        ))}
        <BigButton label="Gọi cấp cứu 115" icon="phone" tone="danger" height={Touch.parent} onPress={() => call('115')} />
      </ScrollWithHint>
      <BigButton
        label="Quay lại"
        icon="back"
        tone="paper"
        height={Touch.parent}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/parent'))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
});

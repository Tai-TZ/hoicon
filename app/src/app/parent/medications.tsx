import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadingDots } from '@/components/loading';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Chip, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { minutesOf, spokenTime } from '@/lib/format';
import type { Titles } from '@/lib/honorific';
import { type DoseSlot, medicationStore, slotsOf, syncMedications } from '@/lib/medications';
import { say, stopSpeaking } from '@/lib/speak';

function medLine(med: { drug: string; dose: string }): string {
  return [med.drug, med.dose].filter(Boolean).join(' ');
}

function spokenSchedule(slots: readonly DoseSlot[], t: Titles): string {
  if (!slots.length) return `${t.Child} chưa thêm thuốc nào cho ${t.parent}.`;
  const lines = slots.map((slot) => `${spokenTime(slot.time)}: ${slot.meds.map(medLine).join(', ')}`);
  return `Thuốc hôm nay của ${t.parent}. ${lines.join('. ')}`;
}

/** "Thuốc hôm nay": giờ uống rất to, thuốc của từng giờ, giờ kế tiếp nổi bật. Mở xong tự đọc to. */
export default function MedicationsScreen() {
  const router = useRouter();
  const t = useTitles();
  const meds = useStore(medicationStore);
  const now = useNow();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    syncMedications({ parent: t.parent })
      .then(() => setOffline(false))
      .catch(() => setOffline(true));
  }, [t.parent]);

  const slots = slotsOf(meds ?? []);
  const nowDate = new Date(now);
  const minutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const nextIndex = slots.findIndex((slot) => minutesOf(slot.time) >= minutes);

  // Đọc to một lần khi đã có lịch (từ bản lưu hoặc vừa tải).
  const spoken = useRef(false);
  useEffect(() => {
    if (spoken.current || meds === null) return;
    spoken.current = true;
    say(spokenSchedule(slotsOf(meds), t));
  }, [meds, t]);

  const back = () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Txt size={FontSize.title} weight="bold">
        Thuốc hôm nay
      </Txt>
      <ScrollWithHint>
        {meds === null && !offline && (
          <View style={styles.loading}>
            <LoadingDots />
          </View>
        )}
        {meds === null && offline && (
          <Card>
            <Txt size={FontSize.parentBody}>Chưa tải được lịch thuốc. {t.Parent} mở lại sau nhé.</Txt>
          </Card>
        )}
        {meds !== null && slots.length === 0 && (
          <Card>
            <Txt size={FontSize.parentLarge} weight="bold">
              Chưa có thuốc nào
            </Txt>
            <Txt size={FontSize.parentBody} color={Colors.textMuted}>
              Khi {t.child} thêm đơn thuốc, giờ uống sẽ hiện ở đây và máy sẽ nhắc {t.parent}.
            </Txt>
          </Card>
        )}
        {slots.map((slot, index) => (
          <SlotCard key={slot.time} slot={slot} state={index === nextIndex ? 'next' : nextIndex === -1 || index < nextIndex ? 'past' : 'later'} />
        ))}
        {slots.length > 0 && (
          <Txt size={FontSize.sub} color={Colors.textMuted}>
            Có gì chưa rõ, {t.parent} hỏi bác sĩ hoặc dược sĩ nhé.
          </Txt>
        )}
      </ScrollWithHint>
      <View style={styles.buttons}>
        <BigButton label="Nghe lại" icon="speaker" tone="soft" height={Touch.parent} onPress={() => say(spokenSchedule(slots, t))} />
        <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} onPress={back} />
      </View>
    </SafeAreaView>
  );
}

function SlotCard({ slot, state }: { slot: DoseSlot; state: 'next' | 'past' | 'later' }) {
  const next = state === 'next';
  return (
    <Card color={next ? Colors.primarySoft : Colors.surface} style={state === 'past' ? styles.past : undefined}>
      <View style={styles.slotHead}>
        <Txt size={FontSize.display} weight="bold" color={next ? Colors.primary : Colors.text}>
          {slot.time}
        </Txt>
        {next && <Chip label="Lần tới" size={FontSize.sub} color={Colors.white} bg={Colors.primary} border={Colors.primary} />}
        {state === 'past' && <Chip label="Đã qua giờ" size={FontSize.sub} color={Colors.textMuted} />}
      </View>
      {slot.meds.map((med, index) => (
        <View key={`${med.prescription_id}-${med.drug}-${index}`} style={styles.med}>
          <Txt size={FontSize.parentLarge} weight="bold">
            {medLine(med)}
          </Txt>
          {!!med.note && (
            <Txt size={FontSize.parentBody} color={Colors.textMuted}>
              {med.note}
            </Txt>
          )}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  loading: { alignItems: 'center', paddingVertical: Spacing.five },
  past: { opacity: 0.6 },
  slotHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  med: { gap: Spacing.half },
  buttons: { gap: Spacing.three },
});

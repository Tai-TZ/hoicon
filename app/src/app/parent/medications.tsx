import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/art/empty-state';
import { LoadingDots } from '@/components/loading';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Chip, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useBackHome } from '@/hooks/use-back-home';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { dosesToday, takeDose } from '@/lib/api';
import { clock, minutesOf, spokenTime } from '@/lib/format';
import type { Titles } from '@/lib/honorific';
import { type DoseSlot, medicationStore, medLine, slotsOf, syncMedications } from '@/lib/medications';
import { say } from '@/lib/speak';
import type { DoseSlot as DoseState } from '@/types/api';

/** Bấm "Đã uống" sớm hơn giờ uống tối đa chừng này phút (máy chủ cũng cho phép đúng chừng này). */
const EARLY_MINUTES = 60;

function spokenSchedule(slots: readonly DoseSlot[], t: Titles): string {
  if (!slots.length) return `${t.Child} chưa thêm thuốc nào cho ${t.parent}.`;
  const lines = slots.map((slot) => `${spokenTime(slot.time)}: ${slot.meds.map(medLine).join(', ')}`);
  return `Thuốc hôm nay của ${t.parent}. ${lines.join('. ')}`;
}

/**
 * "Thuốc hôm nay": giờ uống rất to, thuốc của từng giờ, giờ kế tiếp nổi bật. Mở xong tự đọc to.
 * Mỗi giờ đã tới có nút "Đã uống"; bấm rồi thì hiện "Đã uống lúc…". Quên bấm hai lần liền thì máy chủ báo con.
 */
export default function MedicationsScreen() {
  const t = useTitles();
  const meds = useStore(medicationStore);
  const now = useNow();
  const [offline, setOffline] = useState(false);
  const [doses, setDoses] = useState<Record<string, DoseState>>({});
  const [failed, setFailed] = useState<string | null>(null);

  const loadDoses = useCallback(() => {
    dosesToday()
      .then((today) => setDoses(Object.fromEntries(today.slots.map((slot) => [slot.time, slot]))))
      .catch(() => undefined);
  }, []);

  useEffect(loadDoses, [loadDoses]);

  const take = (time: string) => {
    setFailed(null);
    takeDose(time)
      .then(() => {
        say(`Đã ghi ${t.parent} uống thuốc ${spokenTime(time)} rồi.`);
        loadDoses();
      })
      .catch(() => {
        setFailed(time);
        say(`Chưa ghi được, ${t.parent} bấm lại nhé.`);
      });
  };

  useEffect(() => {
    syncMedications()
      .then(() => setOffline(false))
      .catch(() => setOffline(true));
  }, []);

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

  const back = useBackHome();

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
          <EmptyState
            large
            figure="parent"
            title="Chưa có thuốc nào"
            body={`Khi ${t.child} thêm đơn thuốc, giờ uống sẽ hiện ở đây và máy sẽ nhắc ${t.parent}.`}
          />
        )}
        {slots.map((slot, index) => (
          <SlotCard
            key={slot.time}
            slot={slot}
            state={index === nextIndex ? 'next' : nextIndex === -1 || index < nextIndex ? 'past' : 'later'}
            dose={doses[slot.time]}
            canTake={minutes >= minutesOf(slot.time) - EARLY_MINUTES}
            failed={failed === slot.time}
            onTake={() => take(slot.time)}
            t={t}
          />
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

function SlotCard({
  slot,
  state,
  dose,
  canTake,
  failed,
  onTake,
  t,
}: {
  slot: DoseSlot;
  state: 'next' | 'past' | 'later';
  dose: DoseState | undefined;
  canTake: boolean;
  failed: boolean;
  onTake: () => void;
  t: Titles;
}) {
  const next = state === 'next';
  const taken = dose?.status === 'taken';
  return (
    <Card color={next ? Colors.primarySoft : Colors.surface} style={state === 'past' ? styles.past : undefined}>
      <View style={styles.slotHead}>
        <Txt size={FontSize.display} weight="bold" color={next ? Colors.primary : Colors.text}>
          {slot.time}
        </Txt>
        {next && <Chip label="Lần tới" size={FontSize.sub} color={Colors.white} bg={Colors.primary} border={Colors.primary} />}
        {taken && (
          <Chip
            label={dose?.recorded_at ? `Đã uống lúc ${clock(dose.recorded_at)}` : 'Đã uống'}
            icon="checkCircle"
            size={FontSize.sub}
            color={Colors.safeText}
            bg={Colors.safeSoft}
            border={Colors.safe}
          />
        )}
        {!taken && state === 'past' && <Chip label="Đã qua giờ" size={FontSize.sub} color={Colors.textMuted} />}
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
      {slot.meds.some((med) => med.member_id === null) && (
        <Txt size={FontSize.parentBody} weight="semibold" color={Colors.warnText}>
          Có thuốc chưa rõ của ai. {t.Parent} hỏi {t.child} trước khi uống nhé.
        </Txt>
      )}
      {!taken && canTake && <BigButton label="Đã uống" icon="check" height={Touch.parent} onPress={onTake} />}
      {failed && (
        <Txt size={FontSize.parentBody} color={Colors.dangerText}>
          Chưa ghi được, {t.parent} bấm lại nhé.
        </Txt>
      )}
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

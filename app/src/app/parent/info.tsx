import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ParentAvatar } from '@/components/art/framed-avatar';
import { ScrollWithHint } from '@/components/scroll-with-hint';
import { BigButton, Card, Txt } from '@/components/ui';
import { Colors, FontSize, Riso, Spacing, Touch } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { allCallees } from '@/lib/callees';
import { contactStore, isEmptyProfile, profileStore, syncContacts, syncProfile } from '@/lib/family-info';
import { prettyPhone } from '@/lib/format';
import { medicationStore, syncMedications } from '@/lib/medications';
import { useSession } from '@/lib/session';
import { call, say, stopSpeaking } from '@/lib/speak';
import type { Profile } from '@/types/api';

const EMERGENCY_NUMBER = '115';

type Row = { label: string; value: string };

function profileRows(profile: Profile | undefined, year: number): Row[] {
  if (!profile) return [];
  const rows: Row[] = [];
  if (profile.birth_year) rows.push({ label: 'Tuổi', value: `${year - profile.birth_year} tuổi (sinh năm ${profile.birth_year})` });
  const add = (label: string, value: string) => {
    if (value.trim()) rows.push({ label, value: value.trim() });
  };
  add('Địa chỉ', profile.address);
  add('Bệnh đang có', profile.health_conditions);
  add('Dị ứng', profile.allergies);
  add('Nhóm máu', profile.blood_type);
  add('Nơi khám quen', profile.hospital);
  add('Bảo hiểm y tế', profile.insurance);
  add('Cần biết thêm', profile.notes);
  return rows;
}

/**
 * "Thông tin của mẹ": thẻ để bố mẹ đưa cho người đang giúp (hàng xóm, nhân viên y tế): tên, tuổi, bệnh,
 * dị ứng, thuốc đang dùng, người cần gọi. Chữ rất to, đọc to được, có nút Gọi. Mở được cả khi mất mạng
 * nhờ bản đã lưu trên máy.
 */
export default function ParentInfoScreen() {
  const router = useRouter();
  const t = useTitles();
  const { member } = useSession();
  const memberId = member?.id ?? null;
  const profiles = useStore(profileStore);
  const contacts = useStore(contactStore);
  const meds = useStore(medicationStore);
  const now = useNow();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!memberId) return;
    Promise.all([syncProfile(memberId), syncContacts(), syncMedications()])
      .then(() => setOffline(false))
      .catch(() => setOffline(true));
    return () => stopSpeaking();
  }, [memberId]);

  const profile = memberId ? profiles?.[memberId] : undefined;
  const rows = profileRows(profile, new Date(now).getFullYear());
  const medLines = (meds ?? []).map((m) => `${[m.drug, m.dose].filter(Boolean).join(' ')}${m.times.length ? ` — ${m.times.join(', ')}` : ''}`);
  const people = allCallees(t, contacts).filter((c) => c.emergency);
  const name = member?.display_name ?? t.Parent;

  const readAloud = () => {
    const parts = [`Đây là thông tin của ${name}`, ...rows.map((r) => `${r.label}: ${r.value}`)];
    if (medLines.length) parts.push(`Thuốc đang dùng: ${medLines.join('. ')}`);
    if (people.length) parts.push(`Người cần gọi: ${people.map((p) => `${p.name}, số ${p.phone.split('').join(' ')}`).join('. ')}`);
    say(parts.join('. '));
  };

  const back = () => {
    stopSpeaking();
    if (router.canGoBack()) router.back();
    else router.replace('/parent');
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollWithHint>
        <View style={styles.hero}>
          <ParentAvatar size={120} animated={false} />
          <View style={styles.flex}>
            <Txt size={FontSize.title} weight="bold">
              {name}
            </Txt>
            <Txt size={FontSize.parentBody} color={Colors.textMuted}>
              Đưa màn hình này cho người đang giúp {t.parent}.
            </Txt>
          </View>
        </View>

        {offline && (
          <Txt size={FontSize.sub} color={Colors.textMuted}>
            Chưa có mạng, đang hiện thông tin đã lưu.
          </Txt>
        )}

        {isEmptyProfile(profile) && (
          <Card>
            <Txt size={FontSize.parentBody}>
              {t.Child} chưa điền thông tin sức khoẻ. Nhờ {t.child} điền trong app của {t.child} nhé.
            </Txt>
          </Card>
        )}

        {rows.length > 0 && (
          <Card style={styles.inked}>
            {rows.map((row) => (
              <View key={row.label} style={styles.row}>
                <Txt size={FontSize.sub} color={Colors.textMuted}>
                  {row.label}
                </Txt>
                <Txt size={FontSize.parentLarge} weight="bold">
                  {row.value}
                </Txt>
              </View>
            ))}
          </Card>
        )}

        {medLines.length > 0 && (
          <Card>
            <Txt size={FontSize.sub} color={Colors.textMuted}>
              Thuốc đang dùng
            </Txt>
            {medLines.map((line) => (
              <Txt key={line} size={FontSize.parentBody} weight="semibold">
                {line}
              </Txt>
            ))}
          </Card>
        )}

        <Card>
          <Txt size={FontSize.sub} color={Colors.textMuted}>
            Khi cần, gọi
          </Txt>
          {people.map((person) => (
            <BigButton
              key={person.key}
              label={`Gọi ${person.name}`}
              sub={[person.relation, prettyPhone(person.phone)].filter(Boolean).join(' · ')}
              icon="phone"
              tone="paper"
              height={Touch.parent}
              onPress={() => call(person.phone)}
            />
          ))}
          <BigButton label={`Gọi cấp cứu ${EMERGENCY_NUMBER}`} icon="phone" tone="danger" height={Touch.parent} onPress={() => call(EMERGENCY_NUMBER)} />
        </Card>
      </ScrollWithHint>
      <View style={styles.buttons}>
        <BigButton label="Đọc to" icon="speaker" tone="soft" height={Touch.parent} style={styles.flex} onPress={readAloud} />
        <BigButton label="Quay lại" icon="back" tone="paper" height={Touch.parent} style={styles.flex} onPress={back} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three, gap: Spacing.three },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  // Thẻ thông tin chính viền mực như con dấu, để người giúp nhận ra ngay.
  inked: { borderColor: Riso.ink, borderWidth: Riso.outline },
  row: { gap: Spacing.half, paddingBottom: Spacing.two },
  buttons: { flexDirection: 'row', gap: Spacing.three },
});

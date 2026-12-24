import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FramedAvatar } from '@/components/art/framed-avatar';
import { SectionHeading } from '@/components/art/section-heading';
import { Page } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { Card, Chip, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, getDigest } from '@/lib/api';
import { CHECKIN_LABEL } from '@/lib/checkins';
import { clock, longDate } from '@/lib/format';
import { capitalize, whichParent } from '@/lib/honorific';
import type { CheckinStatus, Digest } from '@/types/api';

const STATUS_COLOR: Record<CheckinStatus, string> = {
  good: Colors.primary,
  tired: Colors.warnText,
  unwell: Colors.dangerText,
  missed: Colors.textMuted,
};

/** Một con số to và nhãn của nó. */
function Stat({ value, label, tone = Colors.text }: { value: number; label: string; tone?: string }) {
  return (
    <View style={styles.stat}>
      <Txt size={FontSize.display} weight="bold" color={tone}>
        {value}
      </Txt>
      <Txt size={FontSize.small} color={Colors.textMuted} center>
        {label}
      </Txt>
    </View>
  );
}

/**
 * "Hôm nay của mẹ": bản tin buổi tối cho người con, mở từ thông báo. Bao nhiêu câu Hỏi Con đã trả lời,
 * bao nhiêu câu đang chờ bạn, hỏi thăm sáng nay, lịch hẹn ngày mai.
 */
export default function DigestScreen() {
  const router = useRouter();
  const t = useTitles();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const [digest, setDigest] = useState<Digest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      getDigest(day)
        .then((next) => {
          setDigest(next);
          setError(null);
        })
        .catch((e: unknown) => setError(errorMessage(e, 'Chưa tải được bản tin.'))),
    [day],
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Page
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load().finally(() => setRefreshing(false));
      }}>
      <Stack.Screen options={{ title: `Hôm nay của ${t.parent}` }} />
      {!digest ? (
        <View style={styles.center}>
          {error ? (
            <>
              <Txt color={Colors.dangerText} center>
                {error}
              </Txt>
              <SmallButton label="Thử lại" icon="retry" onPress={() => void load()} />
            </>
          ) : (
            <LoadingDots />
          )}
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <FramedAvatar size={84} figure="parent" animated={false} seed={11} />
            <View style={styles.flex}>
              <Txt size={FontSize.small} weight="semibold" color={Colors.primary}>
                {longDate(`${digest.day}T12:00:00+07:00`)}
              </Txt>
              <Txt size={FontSize.sub} weight="semibold">
                {digest.text}
              </Txt>
            </View>
          </View>

          <Card>
            <View style={styles.stats}>
              <Stat value={digest.answered_by_hoicon} label="Hỏi Con đã trả lời" tone={Colors.primary} />
              <Stat value={digest.waiting} label="Chờ bạn" tone={digest.waiting ? Colors.warnText : Colors.text} />
              {digest.red_alerts > 0 && <Stat value={digest.red_alerts} label="Cảnh báo Đỏ" tone={Colors.dangerText} />}
            </View>
            <Txt size={FontSize.small} color={Colors.textMuted} center>
              {t.Parent} hỏi {digest.questions} câu
              {digest.forwarded ? `, ${digest.forwarded} câu được chuyển cho ${t.child}` : ''}.
            </Txt>
            {digest.waiting > 0 && (
              <SmallButton label="Xem câu đang chờ bạn" icon="chevron" tone="primary" onPress={() => router.navigate('/child')} />
            )}
            {!!digest.note_hint && (
              <SmallButton
                label={`Viết lời dặn cho câu ${t.parent} hay hỏi`}
                icon="note"
                onPress={() => router.navigate('/child/notes')}
              />
            )}
          </Card>

          <SectionHeading icon="heart" seed={5} title="Hỏi thăm sáng nay" />
          <Card>
            {digest.checkins.length === 0 ? (
              <Txt color={Colors.textMuted}>Hôm nay không có hỏi thăm.</Txt>
            ) : (
              digest.checkins.map((c) => (
                <View key={c.member_id} style={styles.row}>
                  <Txt weight="semibold" style={styles.flex}>
                    {capitalize(whichParent(t, c.member_id))}
                  </Txt>
                  <Chip label={CHECKIN_LABEL[c.status]} color={STATUS_COLOR[c.status]} border={STATUS_COLOR[c.status]} />
                </View>
              ))
            )}
          </Card>

          {digest.blood_pressures > 0 && (
            <SmallButton
              label={`Xem ${digest.blood_pressures} lần đo huyết áp`}
              icon="pressure"
              onPress={() =>
                t.parents.length === 1
                  ? router.push({ pathname: '/child/pressure/[memberId]', params: { memberId: t.parents[0].id } })
                  : router.navigate('/child/family')
              }
            />
          )}

          <SectionHeading icon="calendar" seed={9} title="Ngày mai" />
          <Card>
            {digest.tomorrow.length === 0 ? (
              <Txt color={Colors.textMuted}>Ngày mai không có lịch hẹn.</Txt>
            ) : (
              digest.tomorrow.map((a) => (
                <View key={`${a.starts_at}-${a.title}`} style={styles.row}>
                  <Txt weight="bold" color={Colors.primary}>
                    {clock(a.starts_at)}
                  </Txt>
                  <Txt style={styles.flex}>{a.title}</Txt>
                </View>
              ))
            )}
          </Card>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stats: { flexDirection: 'row', justifyContent: 'space-around', gap: Spacing.two },
  stat: { alignItems: 'center', flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
});

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ParentAvatar } from '@/components/art/framed-avatar';
import { Page } from '@/components/child/page';
import { Field, OptionGroup } from '@/components/form';
import { LoadingDots } from '@/components/loading';
import { BigButton, Card, Icon, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, getProfile, updateProfile } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { ProfileInput } from '@/types/api';

const BLOOD_TYPES = ['', 'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;

const EMPTY: ProfileInput = {
  birth_year: null,
  address: '',
  health_conditions: '',
  allergies: '',
  blood_type: '',
  hospital: '',
  insurance: '',
  notes: '',
};

/**
 * Hồ sơ của bố mẹ: Hỏi Con dùng để trả lời ngay khi bố mẹ hỏi ("mẹ dị ứng thuốc gì?"), và hiện trên
 * thẻ Thông tin để bố mẹ đưa cho người giúp khi cần. Máy chủ mã hoá vì là thông tin sức khoẻ.
 */
export default function ProfileEditor() {
  const router = useRouter();
  const t = useTitles();
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  const { members } = useSession();
  const member = members.find((m) => m.id === memberId);
  const who = t.parents.length > 1 && member ? member.display_name : t.parent;
  const [form, setForm] = useState<ProfileInput | null>(null);
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getProfile(memberId)
      .then(({ updated_at: _updated, ...profile }) => {
        setForm(profile);
        setYear(profile.birth_year ? String(profile.birth_year) : '');
      })
      .catch((e: unknown) => {
        setForm(EMPTY);
        setError(errorMessage(e, 'Chưa tải được hồ sơ.'));
      });
  }, [memberId]);

  const thisYear = new Date().getFullYear();
  const yearValue = year.trim() ? Number(year) : null;
  const yearError = yearValue !== null && (!Number.isInteger(yearValue) || yearValue < 1900 || yearValue > thisYear) ? 'Năm sinh chưa đúng.' : null;

  const set = (key: Exclude<keyof ProfileInput, 'birth_year'>) => (value: string) => setForm((f) => (f ? { ...f, [key]: value } : f));

  const save = () => {
    if (!form || yearError || busy) return;
    setBusy(true);
    setError(null);
    updateProfile(memberId, { ...form, birth_year: yearValue })
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (!form) {
    return (
      <Page>
        <View style={styles.center}>
          <LoadingDots />
        </View>
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: `Hồ sơ của ${who}` }} />
      <View style={styles.hero}>
        <ParentAvatar size={88} animated={false} />
        <Txt size={FontSize.small} color={Colors.textMuted} style={styles.flex}>
          Khi {t.parent} hỏi “{t.parent} dị ứng thuốc gì?” hay “bệnh viện quen ở đâu?”, Hỏi Con trả lời ngay bằng hồ sơ này. Hồ sơ
          cũng hiện trên thẻ “Thông tin của {t.parent}” để đưa cho người giúp khi cần. Được mã hoá khi lưu.
        </Txt>
      </View>

      <Field
        label="Năm sinh"
        value={year}
        onChangeText={setYear}
        placeholder="Ví dụ: 1955"
        keyboardType="number-pad"
        maxLength={4}
        error={yearError}
      />
      <Field label="Địa chỉ nhà" value={form.address} onChangeText={set('address')} placeholder="Số nhà, ngõ, phường, quận" maxLength={200} multiline />
      <Field
        label="Bệnh đang có"
        value={form.health_conditions}
        onChangeText={set('health_conditions')}
        placeholder="Ví dụ: Huyết áp cao, tiểu đường type 2"
        maxLength={300}
        multiline
      />
      <Field label="Dị ứng" value={form.allergies} onChangeText={set('allergies')} placeholder="Ví dụ: Dị ứng penicillin" maxLength={300} multiline />
      <OptionGroup
        label="Nhóm máu"
        options={BLOOD_TYPES}
        value={(BLOOD_TYPES as readonly string[]).includes(form.blood_type) ? (form.blood_type as (typeof BLOOD_TYPES)[number]) : ''}
        onChange={set('blood_type')}
        format={(type) => type || 'Chưa rõ'}
      />
      <Field label="Bệnh viện, phòng khám quen" value={form.hospital} onChangeText={set('hospital')} placeholder="Ví dụ: BV Thanh Nhàn" maxLength={200} />
      <Field
        label="Bảo hiểm y tế"
        value={form.insurance}
        onChangeText={set('insurance')}
        placeholder="Ví dụ: BHYT đăng ký khám ở BV Thanh Nhàn"
        hint="Chỉ ghi nơi đăng ký khám, không ghi số thẻ."
        maxLength={200}
      />
      <Field
        label="Người giúp cần biết thêm"
        value={form.notes}
        onChangeText={set('notes')}
        placeholder="Ví dụ: Nghe kém tai trái, đi lại cần gậy"
        maxLength={500}
        multiline
      />

      <Card color={Colors.warnSoft}>
        <View style={styles.row}>
          <Icon name="lock" size={18} color={Colors.warnText} />
          <Txt size={FontSize.small} color={Colors.warnText} style={styles.flex}>
            Đừng ghi số thẻ ngân hàng, số thẻ bảo hiểm, mật khẩu hay mã OTP vào hồ sơ.
          </Txt>
        </View>
      </Card>
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton
        label={busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
        icon="check"
        height={Touch.child + 4}
        fontSize={FontSize.sub}
        disabled={busy || !!yearError}
        onPress={save}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: Spacing.five },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});

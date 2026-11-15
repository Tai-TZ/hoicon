import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Page } from '@/components/child/page';
import { Field, SwitchRow } from '@/components/form';
import { BigButton, Card, Icon, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { createContact, deleteContact, errorMessage, updateContact } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { contactStore, syncContacts } from '@/lib/family-info';
import { looksLikePhone } from '@/lib/phone';

const RELATIONS = ['Bác sĩ', 'Hàng xóm', 'Họ hàng', 'Tổ trưởng', 'Bạn thân'] as const;

/** Thêm (id = "new") hoặc sửa một người trong danh bạ tin cậy; xoá. */
export default function ContactEditor() {
  const router = useRouter();
  const t = useTitles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const existing = isNew ? null : (contactStore.get()?.find((c) => c.id === id) ?? null);
  const [name, setName] = useState(existing?.name ?? '');
  const [relation, setRelation] = useState(existing?.relation ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [emergency, setEmergency] = useState(existing?.emergency ?? false);
  const [onHome, setOnHome] = useState(existing?.show_on_parent_home ?? false);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameError = name.trim() ? null : 'Nhập tên.';
  const phoneError = !phone.trim() ? 'Nhập số điện thoại.' : looksLikePhone(phone) ? null : 'Số điện thoại chưa đúng.';

  const save = () => {
    setShowErrors(true);
    setError(null);
    if (nameError || phoneError || busy) return;
    setBusy(true);
    const input = {
      name: name.trim(),
      relation: relation.trim(),
      phone: phone.trim(),
      note: note.trim(),
      emergency,
      show_on_parent_home: onHome,
      position: existing?.position,
    };
    (isNew ? createContact(input) : updateContact(id, input))
      .then(() => syncContacts())
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Xoá ${existing?.name ?? 'người này'}?`,
      message: `Hỏi Con sẽ không trả lời số của người này cho ${t.parent} nữa.`,
      confirmLabel: 'Xoá',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    deleteContact(id)
      .then(() => syncContacts())
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa xoá được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (!isNew && !existing) {
    return (
      <Page>
        <Txt color={Colors.textMuted}>Không tìm thấy người này. Có thể đã bị xoá.</Txt>
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: isNew ? 'Thêm người tin cậy' : 'Sửa người tin cậy' }} />
      <Field label="Tên" value={name} onChangeText={setName} placeholder="Ví dụ: Bác sĩ Hùng" maxLength={60} error={showErrors ? nameError : null} />
      <Field label="Là ai với gia đình" value={relation} onChangeText={setRelation} placeholder="Ví dụ: Bác sĩ" maxLength={40} />
      <View style={styles.presets}>
        {RELATIONS.map((preset) => (
          <Pressable
            key={preset}
            accessibilityRole="button"
            onPress={() => setRelation(preset)}
            style={[styles.preset, relation === preset && styles.presetActive]}>
            <Txt size={FontSize.small} weight="semibold" color={relation === preset ? Colors.white : Colors.text}>
              {preset}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Field
        label="Số điện thoại"
        value={phone}
        onChangeText={setPhone}
        placeholder="0912 345 678"
        keyboardType="phone-pad"
        maxLength={20}
        error={showErrors ? phoneError : null}
      />
      <Field label="Ghi chú" value={note} onChangeText={setNote} placeholder="Ví dụ: Khám tim ở BV Bạch Mai, gọi giờ hành chính" maxLength={200} multiline />
      <Card>
        <SwitchRow
          label={`Nút gọi trên màn hình của ${t.parent}`}
          hint="Màn hình chính chỉ hiện tối đa 3 nút gọi (kể cả các con); người khác nằm trong nút “Gọi người khác”."
          value={onHome}
          onChange={setOnHome}
        />
        <SwitchRow
          label="Người cần gọi khi khẩn cấp"
          hint={`Hiện trên thẻ “Thông tin của ${t.parent}” để người đang giúp ${t.parent} gọi được ngay.`}
          value={emergency}
          onChange={setEmergency}
        />
      </Card>
      <Card color={Colors.warnSoft}>
        <View style={styles.row}>
          <Icon name="lock" size={18} color={Colors.warnText} />
          <Txt size={FontSize.small} color={Colors.warnText} style={styles.flex}>
            Chỉ lưu người thật sự tin cậy. Không ghi số tài khoản, số thẻ hay mật khẩu vào ghi chú.
          </Txt>
        </View>
      </Card>
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton label={busy ? 'Đang lưu…' : 'Lưu'} icon="check" height={Touch.child + 4} fontSize={FontSize.sub} disabled={busy} onPress={save} />
      {!isNew && (
        <View style={styles.remove}>
          <TextLink label="Xoá khỏi danh bạ" color={Colors.dangerText} center onPress={() => void remove()} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  preset: {
    minHeight: Touch.min - 8,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  presetActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  remove: { alignItems: 'center', marginTop: Spacing.two },
});

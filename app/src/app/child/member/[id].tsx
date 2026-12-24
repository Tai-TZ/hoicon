import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Page } from '@/components/child/page';
import { Field, OptionGroup } from '@/components/form';
import { BigButton, TextLink, Txt } from '@/components/ui';
import { ROLE_LABEL } from '@/constants/labels';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { addMember, errorMessage, removeMember, updateMember } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { capitalize, PARENT_TITLES, suggestTitle } from '@/lib/honorific';
import { looksLikePhone, phoneOrNull } from '@/lib/phone';
import { useSession } from '@/lib/session';
import type { ParentTitle, Role } from '@/types/api';

const ROLES: readonly Role[] = ['parent', 'child'];

/** Thêm người vào gia đình (id = "new") hoặc sửa tên, số điện thoại; gỡ người khỏi gia đình. */
export default function MemberScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { members, member: self, refresh } = useSession();
  const t = useTitles();
  const existing = members.find((m) => m.id === id) ?? null;
  const isNew = id === 'new';
  const [role, setRole] = useState<Role>('parent');
  const [name, setName] = useState(existing?.display_name ?? '');
  // null: chưa bấm chọn, theo cách gọi đang dùng (người cũ) hoặc đoán từ tên (người mới).
  const [chosenTitle, setChosenTitle] = useState<ParentTitle | null>(null);
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isParent = (existing?.role ?? role) === 'parent';
  const title = chosenTitle ?? t.parents.find((p) => p.id === id)?.title ?? suggestTitle(name, t);

  const nameError = name.trim() ? null : 'Nhập tên.';
  const phoneError = !phone.trim() || looksLikePhone(phone) ? null : 'Số điện thoại chưa đúng.';

  const save = () => {
    setShowErrors(true);
    setError(null);
    if (nameError || phoneError || busy) return;
    setBusy(true);
    const body = {
      display_name: name.trim(),
      phone: phoneOrNull(phone),
      // Người cũ không đổi cách gọi thì không gửi, để vẫn theo cách gọi chung của gia đình.
      ...(isParent && (isNew || chosenTitle) ? { title } : {}),
    };
    (isNew ? addMember({ role, ...body }) : updateMember(id, body))
      .then(async (saved) => {
        await refresh();
        // Người mới chưa có máy: sang luôn bước ghép máy.
        if (isNew) router.replace({ pathname: '/child/pair/[memberId]', params: { memberId: saved.id } });
        else router.back();
      })
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await confirm({
      title: `Gỡ ${existing.display_name} khỏi gia đình?`,
      message: 'Máy của người này sẽ bị đăng xuất và không nhận tin của gia đình nữa.',
      confirmLabel: 'Gỡ khỏi gia đình',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    removeMember(existing.id)
      .then(() => refresh())
      .then(() => router.back())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa gỡ được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  if (!isNew && !existing) {
    return (
      <Page>
        <Txt color={Colors.textMuted}>Không tìm thấy người này. Có thể đã bị gỡ khỏi gia đình.</Txt>
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: isNew ? 'Thêm người' : 'Sửa thông tin' }} />
      {isNew && (
        <OptionGroup
          label="Người này là"
          options={ROLES}
          value={role}
          onChange={setRole}
          format={(r) => (r === 'parent' ? 'Bố mẹ, ông bà' : ROLE_LABEL[r])}
        />
      )}
      <Field
        label="Tên"
        value={name}
        onChangeText={setName}
        placeholder={isParent ? 'Ví dụ: Lan' : 'Ví dụ: Hà'}
        autoCapitalize="words"
        maxLength={50}
        error={showErrors ? nameError : null}
      />
      {isParent && (
        <OptionGroup label="Hỏi Con gọi người này là" options={PARENT_TITLES} value={title} onChange={setChosenTitle} format={capitalize} />
      )}
      <Field
        label="Số điện thoại"
        value={phone}
        onChangeText={setPhone}
        placeholder="0912 345 678"
        keyboardType="phone-pad"
        maxLength={20}
        hint="Để bấm gọi nhanh khi có cảnh báo."
        error={showErrors ? phoneError : null}
      />
      {!!error && <Txt color={Colors.dangerText}>{error}</Txt>}
      <BigButton
        label={busy ? 'Đang lưu…' : isNew ? 'Thêm và tạo mã ghép máy' : 'Lưu'}
        icon="check"
        height={Touch.child + 4}
        fontSize={FontSize.sub}
        disabled={busy}
        onPress={save}
      />
      {existing && existing.id !== self?.id && (
        <View style={styles.remove}>
          <TextLink label="Gỡ khỏi gia đình" color={Colors.dangerText} center onPress={() => void remove()} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  remove: { alignItems: 'center', marginTop: Spacing.three },
});

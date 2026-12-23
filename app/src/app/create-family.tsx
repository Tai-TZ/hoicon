import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SonAvatar } from '@/components/art/framed-avatar';
import { CheckRow, Field, OptionGroup } from '@/components/form';
import { BigButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { createFamily, errorMessage } from '@/lib/api';
import { capitalize, CHILD_TITLES, PARENT_TITLES } from '@/lib/honorific';
import { looksLikePhone, phoneOrNull } from '@/lib/phone';
import { useSession } from '@/lib/session';
import type { ChildTitle, ParentTitle } from '@/types/api';

/** Người con tạo gia đình: tên, cách xưng hô, số điện thoại để hai bên gọi nhau, đồng ý cách giữ dữ liệu. */
export default function CreateFamily() {
  const router = useRouter();
  const { signIn } = useSession();
  const [childName, setChildName] = useState('');
  const [parentTitle, setParentTitle] = useState<ParentTitle>('mẹ');
  const [childTitle, setChildTitle] = useState<ChildTitle>('con');
  const [parentName, setParentName] = useState('');
  const [childPhone, setChildPhone] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const Parent = capitalize(parentTitle);
  const errors = {
    childName: childName.trim() ? null : 'Nhập tên của bạn.',
    childPhone: !childPhone.trim()
      ? `Cần số của bạn để ${parentTitle} bấm “Gọi ${childTitle}”.`
      : looksLikePhone(childPhone)
        ? null
        : 'Số điện thoại chưa đúng.',
    parentPhone: !parentPhone.trim() || looksLikePhone(parentPhone) ? null : 'Số điện thoại chưa đúng.',
    consent: consent ? null : 'Cần đồng ý trước khi tạo gia đình.',
  };
  const valid = Object.values(errors).every((e) => e === null);

  const submit = () => {
    setShowErrors(true);
    setServerError(null);
    if (!valid || busy) return;
    setBusy(true);
    createFamily({
      child_name: childName.trim(),
      parent_title: parentTitle,
      child_title: childTitle,
      parent_name: parentName.trim() || undefined,
      child_phone: phoneOrNull(childPhone),
      parent_phone: phoneOrNull(parentPhone),
    })
      .then((session) => signIn(session))
      .catch((e: unknown) => setServerError(errorMessage(e, 'Chưa tạo được gia đình. Thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  const shown = (error: string | null) => (showErrors ? error : null);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TextLink label="‹ Quay lại" onPress={() => router.back()} />
          <View style={styles.hero}>
            <SonAvatar size={88} animated={false} seed={17} />
            <Txt size={FontSize.heading} weight="bold" style={styles.flex}>
              Tạo gia đình
            </Txt>
          </View>
          <Txt color={Colors.textMuted}>
            Bạn cài Hỏi Con trên máy mình trước. Xong bước này, bạn sẽ có mã 6 số để ghép máy của {parentTitle}.
          </Txt>

          <Field
            label="Tên của bạn"
            value={childName}
            onChangeText={setChildName}
            placeholder="Ví dụ: Minh"
            autoCapitalize="words"
            maxLength={50}
            error={shown(errors.childName)}
          />
          <OptionGroup label="Bạn gọi bố mẹ là gì?" options={PARENT_TITLES} value={parentTitle} onChange={setParentTitle} format={capitalize} />
          <OptionGroup label={`${Parent} gọi bạn là gì?`} options={CHILD_TITLES} value={childTitle} onChange={setChildTitle} format={capitalize} />
          <Field
            label={`Tên của ${parentTitle} (không bắt buộc)`}
            value={parentName}
            onChangeText={setParentName}
            placeholder="Ví dụ: Lan"
            autoCapitalize="words"
            maxLength={50}
            hint={`App vẫn gọi là “${parentTitle}”, tên chỉ để bạn dễ nhận ra.`}
          />
          <Field
            label="Số điện thoại của bạn"
            value={childPhone}
            onChangeText={setChildPhone}
            placeholder="0912 345 678"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={20}
            hint={`Để ${parentTitle} bấm “Gọi ${childTitle}” là gọi được bạn.`}
            error={shown(errors.childPhone)}
          />
          <Field
            label={`Số điện thoại của ${parentTitle} (nếu có)`}
            value={parentPhone}
            onChangeText={setParentPhone}
            placeholder="0987 654 321"
            keyboardType="phone-pad"
            maxLength={20}
            hint={`Để bạn bấm “Gọi ${parentTitle}” khi có cảnh báo.`}
            error={shown(errors.parentPhone)}
          />

          <CheckRow label="Đồng ý với cách Hỏi Con giữ dữ liệu" checked={consent} onChange={setConsent}>
            <Txt>Tôi đã đọc và đồng ý với cách Hỏi Con giữ dữ liệu của gia đình.</Txt>
            <TextLink label="Đọc cách Hỏi Con giữ dữ liệu" onPress={() => router.push('/privacy')} />
          </CheckRow>
          {!!shown(errors.consent) && (
            <Txt size={FontSize.small} color={Colors.dangerText}>
              {errors.consent}
            </Txt>
          )}

          {!!serverError && (
            <Txt weight="semibold" color={Colors.dangerText}>
              {serverError}
            </Txt>
          )}
          <View style={styles.submit}>
            <BigButton label={busy ? 'Đang tạo…' : 'Tạo gia đình'} icon="family" height={Touch.parent} disabled={busy} onPress={submit} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  flex: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  submit: { marginTop: Spacing.two },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
});

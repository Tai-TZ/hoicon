import { StyleSheet, View } from 'react-native';

import { Card, Chip, SmallButton, TextLink, Txt } from '@/components/ui';
import { ROLE_LABEL } from '@/constants/labels';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { prettyPhone } from '@/lib/format';
import { call } from '@/lib/speak';
import type { Member } from '@/types/api';

/** Một người trong gia đình: vai, số điện thoại (bấm để gọi), đã ghép máy chưa. */
export function MemberRow({
  member,
  isSelf,
  onPair,
  onEdit,
}: {
  member: Member;
  isSelf: boolean;
  onPair: () => void;
  onEdit: () => void;
}) {
  const phone = member.phone;
  return (
    <Card>
      <View style={styles.head}>
        <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
          {member.display_name}
          {isSelf ? ' (bạn)' : ''}
        </Txt>
        <Chip label={ROLE_LABEL[member.role]} />
      </View>
      <View style={styles.chips}>
        {member.has_device ? (
          <Chip label="Đã ghép máy" icon="checkCircle" color={Colors.primary} border={Colors.primary} />
        ) : (
          <Chip label="Chưa ghép máy" icon="key" color={Colors.warnText} border={Colors.warn} />
        )}
        {member.telegram_linked && <Chip label="Có Telegram" icon="send" />}
      </View>
      {phone ? (
        <TextLink label={`Gọi ${prettyPhone(phone)}`} onPress={() => call(phone)} />
      ) : (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Chưa có số điện thoại
        </Txt>
      )}
      <View style={styles.actions}>
        {!isSelf && (
          <SmallButton
            label={member.has_device ? 'Ghép máy mới' : 'Tạo mã ghép máy'}
            icon="key"
            tone={member.has_device ? 'paper' : 'primary'}
            style={styles.flex}
            onPress={onPair}
          />
        )}
        <SmallButton label="Sửa" icon="edit" style={isSelf ? styles.flex : undefined} onPress={onEdit} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
});

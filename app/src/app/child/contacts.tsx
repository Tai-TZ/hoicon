import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/art/empty-state';
import { Page } from '@/components/child/page';
import { LoadingDots } from '@/components/loading';
import { Card, Chip, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useStore } from '@/hooks/use-store';
import { useTitles } from '@/hooks/use-titles';
import { errorMessage, updateContact } from '@/lib/api';
import { contactStore, syncContacts } from '@/lib/family-info';
import { prettyPhone } from '@/lib/format';
import type { Contact, ContactInput } from '@/types/api';

function inputOf(contact: Contact, position: number): ContactInput {
  const { name, relation, phone, note, emergency, show_on_parent_home } = contact;
  return { name, relation, phone, note, emergency, show_on_parent_home, position };
}

/**
 * Danh bạ tin cậy: người bố mẹ có thể cần gọi. Hỏi Con trả lời ngay khi bố mẹ hỏi số của họ, kèm nút gọi;
 * người được đánh dấu có nút gọi trên màn hình chính của bố mẹ hoặc trong mục khẩn cấp của thẻ Thông tin.
 */
export default function ContactsScreen() {
  const router = useRouter();
  const t = useTitles();
  const contacts = useStore(contactStore);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      await syncContacts();
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Chưa tải được danh bạ.'));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      contactStore.load();
      load().catch(() => undefined);
    }, [load]),
  );

  // Đổi chỗ với người bên cạnh: lưu lại thứ tự của cả hai.
  const move = (index: number, delta: -1 | 1) => {
    const list = contacts ?? [];
    const other = index + delta;
    if (moving || other < 0 || other >= list.length) return;
    setMoving(true);
    setError(null);
    Promise.all([updateContact(list[index].id, inputOf(list[index], other)), updateContact(list[other].id, inputOf(list[other], index))])
      .then(() => syncContacts())
      .catch((e: unknown) => setError(errorMessage(e, 'Chưa đổi được thứ tự.')))
      .finally(() => setMoving(false));
  };

  const open = (id: string) => router.push({ pathname: '/child/contact/[id]', params: { id } });

  return (
    <Page
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load().finally(() => setRefreshing(false));
      }}>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Khi {t.parent} hỏi “số bác sĩ Hùng là gì?”, Hỏi Con trả lời ngay và hiện nút gọi thật to. Người có dấu “Trên màn hình {t.parent}” có
        nút gọi ngay ở màn hình chính (tối đa 3 người kể cả các con); người “Khẩn cấp” hiện trên thẻ Thông tin của {t.parent}.
      </Txt>
      <SmallButton label="Thêm người" icon="plus" tone="primary" onPress={() => open('new')} />
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {contacts === null && !error && <LoadingDots />}
      {contacts?.length === 0 && (
        <EmptyState
          title="Chưa có ai trong danh bạ"
          body={`Thêm bác sĩ quen, hàng xóm thân, người họ hàng ở gần… để ${t.parent} gọi nhanh khi cần.`}
          seed={21}
        />
      )}
      {contacts?.map((contact, index) => (
        <Pressable key={contact.id} accessibilityRole="button" accessibilityLabel={`${contact.name}. Bấm để sửa`} onPress={() => open(contact.id)}>
          <Card>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Txt size={FontSize.sub} weight="bold">
                  {contact.name}
                </Txt>
                <Txt size={FontSize.small} color={Colors.textMuted}>
                  {[contact.relation, prettyPhone(contact.phone)].filter(Boolean).join(' · ')}
                </Txt>
              </View>
              <Icon name="chevron" size={16} color={Colors.primary} />
            </View>
            {(contact.emergency || contact.show_on_parent_home) && (
              <View style={styles.chips}>
                {contact.emergency && <Chip label="Khẩn cấp" icon="medical" color={Colors.dangerText} border={Colors.dangerSoft} />}
                {contact.show_on_parent_home && <Chip label={`Trên màn hình ${t.parent}`} icon="phone" color={Colors.primary} border={Colors.primary} />}
              </View>
            )}
            {(contacts?.length ?? 0) > 1 && (
              <View style={styles.row}>
                <SmallButton label="Lên" icon="arrowUp" disabled={moving || index === 0} style={styles.flex} onPress={() => move(index, -1)} />
                <SmallButton
                  label="Xuống"
                  icon="arrowDown"
                  disabled={moving || index === (contacts?.length ?? 0) - 1}
                  style={styles.flex}
                  onPress={() => move(index, 1)}
                />
              </View>
            )}
          </Card>
        </Pressable>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  flex: { flex: 1 },
});

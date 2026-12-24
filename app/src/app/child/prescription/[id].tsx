import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Page } from '@/components/child/page';
import { draftOf, emptyItem, type ItemDraft, ItemEditor } from '@/components/child/prescription-form';
import { EventPhoto } from '@/components/event-photo';
import { Field, OptionGroup } from '@/components/form';
import { LoadingDots } from '@/components/loading';
import { BigButton, SmallButton, TextLink, Txt } from '@/components/ui';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import {
  archivePrescription,
  createPrescription,
  errorMessage,
  getEvent,
  listPrescriptions,
  updatePrescription,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { capitalize, whichParent } from '@/lib/honorific';
import type { AskEvent, PrescriptionInput } from '@/types/api';

const MAX_ITEMS = 20;

/**
 * Thêm hoặc sửa đơn thuốc. `id` = "new" để thêm; `eventId` (không bắt buộc) gắn đơn với ảnh bố mẹ đã chụp,
 * ảnh hiện ở trên để đối chiếu khi nhập. Lưu xong đơn ở trạng thái đang dùng và máy bố mẹ sẽ nhắc.
 */
export default function PrescriptionEditor() {
  const router = useRouter();
  const t = useTitles();
  const params = useLocalSearchParams<{ id: string; eventId?: string }>();
  const isNew = params.id === 'new';
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const several = t.parents.length > 1;
  // Bố hay mẹ uống. Nhà nhiều người thì con phải chọn, không đoán: nhắc nhầm người là uống nhầm thuốc.
  const [owner, setOwner] = useState<string | null>(several ? null : (t.parents[0]?.id ?? null));
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<ItemDraft[]>(() => [emptyItem()]);
  const [eventId, setEventId] = useState<string | null>(params.eventId ?? null);
  const [photoEvent, setPhotoEvent] = useState<AskEvent | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sửa đơn có sẵn: không có API lấy một đơn, nên tìm trong danh sách đơn đang dùng.
  useEffect(() => {
    if (isNew) return;
    listPrescriptions()
      .then((list) => {
        const found = list.find((p) => p.id === params.id);
        if (!found) {
          setLoadError('Không tìm thấy đơn này. Có thể đơn đã ngừng dùng.');
          return;
        }
        if (found.member_id) setOwner(found.member_id);
        setTitle(found.title);
        setItems(found.items.length ? found.items.map(draftOf) : [emptyItem()]);
        setEventId(found.event_id);
      })
      .catch((e: unknown) => setLoadError(errorMessage(e, 'Chưa tải được đơn thuốc.')))
      .finally(() => setLoading(false));
  }, [isNew, params.id]);

  // Ảnh đơn thuốc bố mẹ đã chụp, để đối chiếu khi nhập.
  useEffect(() => {
    if (!eventId) return;
    getEvent(eventId)
      .then(setPhotoEvent)
      .catch(() => undefined);
  }, [eventId]);

  const valid = (!!owner || !several) && title.trim().length > 0 && items.length > 0 && items.every((item) => item.drug.trim());

  const whose = several && !owner ? 'người uống' : whichParent(t, owner);

  const save = () => {
    setShowErrors(true);
    setSaveError(null);
    // Ô chọn người ở đầu trang, nút Lưu ở cuối: nói ngay cạnh nút thì con mới thấy.
    if (several && !owner) setSaveError('Chọn đơn này của ai (ở đầu trang) rồi lưu nhé.');
    if (!valid || busy) return;
    const input: PrescriptionInput = {
      member_id: owner,
      title: title.trim(),
      event_id: eventId,
      items: items.map((item) => ({
        drug: item.drug.trim(),
        dose: item.dose.trim(),
        times: item.times,
        note: item.note.trim(),
      })),
    };
    setBusy(true);
    (isNew ? createPrescription(input) : updatePrescription(params.id, input))
      .then(() => router.back())
      .catch((e: unknown) => setSaveError(errorMessage(e, 'Chưa lưu được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  const archive = async () => {
    const ok = await confirm({
      title: 'Ngừng dùng đơn này?',
      message: `Máy của ${whose} sẽ thôi nhắc các thuốc trong đơn.`,
      confirmLabel: 'Ngừng dùng',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    archivePrescription(params.id)
      .then(() => router.back())
      .catch((e: unknown) => setSaveError(errorMessage(e, 'Chưa ngừng được, thử lại nhé.')))
      .finally(() => setBusy(false));
  };

  const updateItem = (key: string, next: ItemDraft) => setItems((list) => list.map((item) => (item.key === key ? next : item)));

  if (loading || loadError) {
    return (
      <Page>
        <View style={styles.center}>
          {loadError ? (
            <>
              <Txt color={Colors.dangerText} center>
                {loadError}
              </Txt>
              <SmallButton label="Quay lại" onPress={() => router.back()} />
            </>
          ) : (
            <LoadingDots />
          )}
        </View>
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: isNew ? 'Thêm đơn thuốc' : 'Sửa đơn thuốc' }} />
      {photoEvent?.image_url && (
        <View style={styles.photo}>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Ảnh {whichParent(t, photoEvent.asked_by)} đã chụp
          </Txt>
          <EventPhoto event={photoEvent} height={300} fit="contain" />
        </View>
      )}
      {several && (
        <View style={styles.owner}>
          <OptionGroup
            label="Đơn này của ai"
            options={t.parents.map((p) => p.id)}
            value={owner ?? ''}
            onChange={setOwner}
            format={(id) => capitalize(whichParent(t, id))}
          />
          <Txt size={FontSize.small} color={showErrors && !owner ? Colors.dangerText : Colors.textMuted}>
            {owner ? `Chỉ máy của ${whose} nhắc đơn này.` : 'Chọn người uống, để máy không nhắc nhầm người kia.'}
          </Txt>
        </View>
      )}
      <Field
        label="Tên đơn"
        value={title}
        onChangeText={setTitle}
        placeholder="Ví dụ: Thuốc huyết áp"
        maxLength={200}
        error={showErrors && !title.trim() ? 'Đặt tên cho đơn để dễ nhận ra.' : null}
      />
      {items.map((item, index) => (
        <ItemEditor
          key={item.key}
          item={item}
          index={index}
          showErrors={showErrors}
          onChange={(next) => updateItem(item.key, next)}
          onRemove={items.length > 1 ? () => setItems((list) => list.filter((i) => i.key !== item.key)) : null}
        />
      ))}
      {items.length < MAX_ITEMS && <SmallButton label="Thêm thuốc khác" icon="plus" onPress={() => setItems((list) => [...list, emptyItem()])} />}

      {!!saveError && (
        <Txt weight="semibold" color={Colors.dangerText}>
          {saveError}
        </Txt>
      )}
      <BigButton label={busy ? 'Đang lưu…' : 'Lưu đơn thuốc'} icon="check" height={Touch.child + 4} fontSize={FontSize.sub} disabled={busy} onPress={save} />
      <Txt size={FontSize.small} color={Colors.textMuted} center>
        Lưu xong, máy của {whose} sẽ nhắc đúng các giờ đã chọn.
      </Txt>
      {!isNew && (
        <View style={styles.archive}>
          <TextLink label="Ngừng dùng đơn này" color={Colors.dangerText} center onPress={() => void archive()} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
  photo: { gap: Spacing.one },
  owner: { gap: Spacing.one },
  archive: { alignItems: 'center', marginTop: Spacing.two },
});

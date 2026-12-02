import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { OptionGroup, SwitchRow } from '@/components/form';
import { LoadingDots } from '@/components/loading';
import { Card, Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useFamilySettingsEditor } from '@/hooks/use-settings-editor';
import { ApiError, errorMessage, getVoices, requestSpeech, withdrawVoiceProposal } from '@/lib/api';
import type { Titles } from '@/lib/honorific';
import { useSession } from '@/lib/session';
import { playPreview, stopSpeaking } from '@/lib/speak';
import type { NaturalVoice, VoiceMode, VoicesInfo } from '@/types/api';

// Mã cho "giọng mặc định của máy chủ" trong danh sách chọn (không gửi lên máy chủ).
const SERVER_DEFAULT = '';

/**
 * Chọn giọng đọc trên máy bố mẹ: giọng máy, giọng tự nhiên dựng sẵn (nghe thử từng giọng),
 * hoặc giọng của con do máy tạo. Phần nào máy chủ chưa hỗ trợ thì ẩn, kèm một dòng lý do.
 */
export function VoiceSettings({ t, selfId }: { t: Titles; selfId: string | null }) {
  const { value, update, error, proposal } = useFamilySettingsEditor();
  const { refresh } = useSession();
  const [withdrawing, setWithdrawing] = useState(false);
  const [voices, setVoices] = useState<VoicesInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    getVoices()
      .then(setVoices)
      .catch((e: unknown) => setLoadError(errorMessage(e, 'Chưa tải được danh sách giọng.')));
    return () => stopSpeaking();
  }, []);

  if (!voices) {
    return <Card>{loadError ? <Txt color={Colors.dangerText}>{loadError}</Txt> : <LoadingDots />}</Card>;
  }

  const ready = voices.family.filter((v) => v.status === 'ready');
  const modes: VoiceMode[] = [
    'device',
    ...(voices.natural_enabled || value.voice === 'natural' ? (['natural'] as const) : []),
    ...((voices.clone_enabled && ready.length) || value.voice === 'child' ? (['child'] as const) : []),
  ];
  const owner = ready.find((v) => v.member_id === value.child_voice_member_id) ?? null;

  const chooseMode = (voice: VoiceMode) => {
    if (voice !== 'child') {
      update({ voice });
      return;
    }
    const pick = owner ?? ready.find((v) => v.member_id === selfId) ?? ready[0];
    if (pick) update({ voice, child_voice_member_id: pick.member_id });
  };

  const preview = (voice: NaturalVoice | null) => {
    const key = voice?.id ?? SERVER_DEFAULT;
    if (previewing === key) {
      stopSpeaking();
      setPreviewing(null);
      return;
    }
    setPreviewing(key);
    setPreviewError(null);
    playPreview(
      () =>
        requestSpeech(
          { text: `${t.Parent} ơi, đây là giọng đọc thử trên máy của ${t.parent}.`, ...(voice ? { natural_voice: voice.id } : {}) },
          15_000,
        ).then((r) => r.audioUrl),
      {
        onError: (e) => setPreviewError(e instanceof ApiError ? e.message : 'Chưa nghe thử được.'),
        onEnd: () => setPreviewing((p) => (p === key ? null : p)),
      },
    );
  };

  const modeLabel = (mode: VoiceMode) => (mode === 'device' ? 'Giọng máy' : mode === 'natural' ? 'Giọng tự nhiên' : `Giọng của ${t.child}`);
  const modeHint: Record<VoiceMode, string> = {
    device: 'Giọng có sẵn của điện thoại. Đọc được cả khi mất mạng.',
    natural: 'Giọng đọc tự nhiên do máy chủ tạo. Mất mạng thì máy tự dùng giọng máy.',
    child: `Lời ${t.child} viết (lời nhắn, lời dặn) đọc bằng giọng ${t.child} do máy tạo; chữ khác vẫn dùng giọng tự nhiên. Máy của ${t.parent} luôn ghi rõ “Giọng ${t.child} do máy tạo”. Nội dung về tiền, mã OTP, đường link hay cài ứng dụng không bao giờ đọc bằng giọng ${t.child}.`,
  };

  const withdraw = () => {
    setWithdrawing(true);
    withdrawVoiceProposal()
      .then(() => refresh())
      .catch(() => undefined)
      .finally(() => setWithdrawing(false));
  };

  return (
    <Card>
      {proposal && (
        // Đổi giọng bố mẹ sẽ nghe (nhất là giọng do máy tạo) chờ bố mẹ nghe thử và đồng ý trên máy của bố mẹ.
        <View style={styles.pending}>
          <View style={styles.row}>
            <Icon name="clock" size={18} color={Colors.primary} />
            <Txt weight="bold" style={styles.flex}>
              Đang chờ {t.parent} đồng ý giọng mới
            </Txt>
          </View>
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Máy của {t.parent} đã báo và cho nghe thử. Tới khi {t.parent} đồng ý, máy vẫn đọc bằng giọng cũ.
          </Txt>
          <SmallButton label={withdrawing ? 'Đang huỷ…' : 'Huỷ đề xuất'} disabled={withdrawing} onPress={withdraw} />
        </View>
      )}
      <OptionGroup label={`Giọng đọc trên máy của ${t.parent}`} options={modes} value={value.voice} onChange={chooseMode} format={modeLabel} />
      <Txt size={FontSize.small} color={Colors.textMuted}>
        {modeHint[value.voice]}
      </Txt>
      <Txt size={FontSize.small} color={Colors.textMuted}>
        Đổi sang giọng khác, hay thu giọng mới, thì máy của {t.parent} cho {t.parent} nghe thử và hỏi đồng ý trước. Quay về giọng máy thì đổi ngay.
      </Txt>
      {!voices.natural_enabled && (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Giọng tự nhiên: máy chủ chưa bật nên chưa chọn được.
        </Txt>
      )}
      {!voices.clone_enabled ? (
        <Txt size={FontSize.small} color={Colors.textMuted}>
          Giọng của {t.child}: máy chủ chưa bật dịch vụ tạo giọng.
        </Txt>
      ) : (
        !ready.length && (
          <Txt size={FontSize.small} color={Colors.textMuted}>
            Giọng của {t.child}: chưa ai ghi giọng. Ghi ở mục “Giọng của tôi” bên dưới.
          </Txt>
        )
      )}

      {voices.natural_enabled && value.voice !== 'device' && (
        <View style={styles.list}>
          <Txt weight="semibold">Giọng tự nhiên dùng cho câu trả lời</Txt>
          {[null, ...voices.natural].map((voice) => {
            const id = voice?.id ?? SERVER_DEFAULT;
            const chosen = (value.natural_voice ?? SERVER_DEFAULT) === id;
            return (
              <View key={id || 'default'} style={[styles.voice, chosen && styles.voiceChosen]}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: chosen }}
                  style={styles.voiceText}
                  onPress={() => update({ natural_voice: voice?.id ?? null })}>
                  <View style={styles.row}>
                    {chosen && <Icon name="checkCircle" size={18} color={Colors.primary} />}
                    <Txt weight="bold">{voice?.name ?? 'Mặc định'}</Txt>
                  </View>
                  <Txt size={FontSize.small} color={Colors.textMuted}>
                    {voice ? [voice.gender, voice.description].filter(Boolean).join(' · ') : 'Giọng máy chủ chọn sẵn'}
                  </Txt>
                </Pressable>
                <SmallButton label={previewing === id ? 'Dừng' : 'Nghe thử'} icon="speaker" onPress={() => preview(voice)} />
              </View>
            );
          })}
          {!!previewError && (
            <Txt size={FontSize.small} color={Colors.dangerText}>
              {previewError}
            </Txt>
          )}
        </View>
      )}

      {value.voice === 'child' && (
        <>
          {ready.length > 1 && (
            <OptionGroup
              label="Giọng của ai đọc câu trả lời"
              options={ready.map((v) => v.member_id)}
              value={owner?.member_id ?? ready[0].member_id}
              onChange={(id) => update({ child_voice_member_id: id })}
              format={(id) => ready.find((v) => v.member_id === id)?.name ?? id}
            />
          )}
          <SwitchRow
            label={`Đọc lời của mỗi người ${t.child} bằng giọng người đó`}
            hint={`Lời nhắn, lời dặn của ai thì đọc bằng giọng người đó (khi giọng đã sẵn sàng); người chưa có giọng thì dùng giọng đã chọn ở trên.`}
            value={value.own_voice_for_replies}
            onChange={(on) => update({ own_voice_for_replies: on })}
          />
          <SwitchRow
            label={`Dùng giọng ${t.child} cho cả câu trả lời thường`}
            hint={`Tắt: chỉ đọc lời ${t.child} tự viết. Bật: đọc cả câu trả lời thường của Hỏi Con. Cảnh báo lừa đảo, cấp cứu luôn đọc bằng giọng khác.`}
            value={value.child_voice_for_answers}
            onChange={(on) => update({ child_voice_for_answers: on })}
          />
        </>
      )}
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two, marginTop: Spacing.two },
  voice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two + Spacing.one,
    borderRadius: Radius.field,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.surface,
  },
  voiceChosen: { borderColor: Colors.primary, backgroundColor: Colors.primarySoft },
  voiceText: { flex: 1, gap: Spacing.half },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  flex: { flex: 1 },
  pending: { gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.field, backgroundColor: Colors.primarySoft },
});

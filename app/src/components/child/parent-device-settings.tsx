import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ClockField } from '@/components/clock-field';
import { OptionGroup, Stepper, SwitchRow } from '@/components/form';
import { Card, SmallButton, TextScaleProvider, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useFamilySettingsEditor } from '@/hooks/use-settings-editor';
import type { Titles } from '@/lib/honorific';
import { minutesOf } from '@/lib/format';
import { SPEECH_RATE, speechRateLabel, TEXT_SCALES } from '@/lib/settings';
import { sayWithDeviceVoice } from '@/lib/speak';

// Đổi giờ hỏi thăm mà giờ báo con không còn sau nó: dời giờ báo con ra sau 3 tiếng (tối đa 23:59).
const DEADLINE_GAP_MIN = 180;

function clockOf(minutes: number): string {
  const m = Math.min(minutes, 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Máy của bố mẹ, người con đổi từ xa: hỏi thăm mỗi sáng, tốc độ giọng máy, cỡ chữ, chuyển câu chưa trả lời
 * được. Máy bố mẹ nhận cài đặt mới khi mở app. (Giọng đọc ở `VoiceSettings`.)
 */
export function ParentDeviceSettings({ t }: { t: Titles }) {
  const { value, update, error } = useFamilySettingsEditor();
  // Người con vừa chọn giờ báo không sau giờ hỏi thăm: giữ giờ cũ và nói vì sao.
  const [deadlineRejected, setDeadlineRejected] = useState(false);

  const changeCheckinTime = (time: string) => {
    setDeadlineRejected(false);
    const at = minutesOf(time);
    if (at >= 23 * 60 + 59) return;
    update(
      minutesOf(value.checkin_deadline) > at
        ? { checkin_time: time }
        : { checkin_time: time, checkin_deadline: clockOf(at + DEADLINE_GAP_MIN) },
    );
  };

  return (
    <Card>
      <SwitchRow
        label="Hỏi thăm mỗi sáng"
        hint={`Mỗi sáng máy ${t.parent} hỏi “Hôm nay ${t.parent} thấy thế nào?” với ba nút: Khoẻ, Hơi mệt, Không khoẻ. “Không khoẻ” báo bạn ngay.`}
        value={value.checkin_enabled}
        onChange={(on) => update({ checkin_enabled: on })}
      />
      {value.checkin_enabled && (
        <>
          <ClockField label="Giờ hỏi thăm" value={value.checkin_time} onChange={changeCheckinTime} />
          <ClockField
            label="Báo bạn nếu tới giờ này chưa trả lời"
            value={value.checkin_deadline}
            hint="Giờ Việt Nam. Phải sau giờ hỏi thăm."
            onChange={(time) => {
              const valid = minutesOf(time) > minutesOf(value.checkin_time);
              setDeadlineRejected(!valid);
              if (valid) update({ checkin_deadline: time });
            }}
          />
          {deadlineRejected && (
            <Txt size={FontSize.small} color={Colors.dangerText}>
              Giờ báo bạn phải sau giờ hỏi thăm.
            </Txt>
          )}
        </>
      )}

      <View style={styles.divider} />
      <Stepper
        label="Tốc độ đọc (giọng máy)"
        valueLabel={`${speechRateLabel(value.speech_rate)} · ${value.speech_rate.toFixed(1)}`}
        value={value.speech_rate}
        min={SPEECH_RATE.min}
        max={SPEECH_RATE.max}
        step={SPEECH_RATE.step}
        onChange={(rate) => update({ speech_rate: rate })}
      />
      <SmallButton
        label="Nghe thử"
        icon="speaker"
        onPress={() => sayWithDeviceVoice(`${t.Parent} ơi, đây là tốc độ đọc trên máy của ${t.parent}.`, value.speech_rate)}
      />

      <View style={styles.divider} />
      <OptionGroup
        label={`Cỡ chữ trên máy của ${t.parent}`}
        options={TEXT_SCALES.map((s) => String(s.value))}
        value={String(value.text_scale)}
        onChange={(scale) => update({ text_scale: Number(scale) })}
        format={(scale) => TEXT_SCALES.find((s) => String(s.value) === scale)?.label ?? scale}
      />
      <View style={styles.preview}>
        <TextScaleProvider value={value.text_scale}>
          <Txt size={FontSize.parentBody} weight="semibold" center>
            {t.Parent} cần hỏi gì cứ nói, {t.child} trả lời ngay
          </Txt>
        </TextScaleProvider>
      </View>

      <View style={styles.divider} />
      <SwitchRow
        label="Xác nhận uống thuốc"
        hint={`Lời nhắc thuốc trên máy ${t.parent} có nút “Đã uống”. Quá giờ uống 2 tiếng mà ${t.parent} chưa bấm, hai lần liền, thì Hỏi Con báo bạn. Bắt đầu tính từ lần đầu ${t.parent} bấm nút.`}
        value={value.dose_check_enabled}
        onChange={(on) => update({ dose_check_enabled: on })}
      />
      <SwitchRow
        label={`Chuyển câu Hỏi Con chưa trả lời được cho ${t.child}`}
        hint="Bật: câu đó hiện ở thẻ Cảnh báo để bạn trả lời, và lưu được thành lời dặn cho lần sau. Tắt: câu đó không gửi cho bạn."
        value={value.forward_unanswered}
        onChange={(on) => update({ forward_unanswered: on })}
      />
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  divider: { height: 1.5, backgroundColor: Colors.line, marginVertical: Spacing.two },
  preview: { padding: Spacing.three, borderRadius: Radius.field, backgroundColor: Colors.bg },
});

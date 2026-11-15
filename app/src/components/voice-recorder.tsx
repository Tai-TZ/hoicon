import type { AudioSource } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Icon, SmallButton, Txt } from '@/components/ui';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import type { VoiceRecorder } from '@/hooks/use-voice-recorder';
import { speak, stopSpeaking } from '@/lib/speak';

function duration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Khung ghi giọng cho máy con: bấm "Ghi giọng" để bắt đầu, bấm "Dừng" để xong (không cần giữ nút),
 * nghe lại, ghi lại hoặc bỏ. `existing`: bản ghi đã lưu trên máy chủ (khi sửa lời dặn).
 */
export function VoiceRecorderBox({
  recorder,
  maxSeconds,
  minSeconds = 0,
  startLabel = 'Ghi giọng',
  existing,
  onRemoveExisting,
}: {
  recorder: VoiceRecorder;
  maxSeconds: number;
  minSeconds?: number;
  startLabel?: string;
  existing?: AudioSource | null;
  onRemoveExisting?: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const { recording, seconds, uri, error, blocked } = recorder;

  // Rời màn hình khi đang nghe lại: dừng phát.
  useEffect(() => () => stopSpeaking(), []);

  const listen = (source: AudioSource) => {
    if (playing) {
      stopSpeaking();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    speak({ text: '', recording: source }, { onEnd: () => setPlaying(false) });
  };

  if (recording) {
    return (
      <View style={[styles.box, styles.live]}>
        <View style={styles.row}>
          <View style={styles.dot} />
          <Txt weight="bold" color={Colors.dangerText} style={styles.flex}>
            Đang ghi {duration(seconds)} / {duration(maxSeconds)}
          </Txt>
        </View>
        <SmallButton label="Dừng ghi" icon="check" tone="danger" onPress={() => void recorder.stop()} />
      </View>
    );
  }

  if (uri) {
    const tooShort = seconds > 0 && seconds < minSeconds;
    return (
      <View style={styles.box}>
        <View style={styles.row}>
          <Icon name="mic" size={20} color={Colors.primary} />
          <Txt weight="semibold" style={styles.flex}>
            Đã ghi {duration(seconds)}
          </Txt>
        </View>
        {tooShort && (
          <Txt size={FontSize.small} color={Colors.warnText}>
            Hơi ngắn: cần ít nhất {minSeconds} giây. Ghi lại nhé.
          </Txt>
        )}
        <View style={styles.row}>
          <SmallButton label={playing ? 'Dừng' : 'Nghe lại'} icon="speaker" style={styles.flex} onPress={() => listen({ uri })} />
          <SmallButton label="Ghi lại" icon="retry" style={styles.flex} onPress={() => void recorder.start()} />
        </View>
        <SmallButton label="Bỏ bản ghi" icon="trash" onPress={recorder.clear} />
      </View>
    );
  }

  return (
    <View style={styles.box}>
      {existing ? (
        <>
          <View style={styles.row}>
            <Icon name="mic" size={20} color={Colors.primary} />
            <Txt weight="semibold" style={styles.flex}>
              Đang có giọng ghi sẵn
            </Txt>
          </View>
          <View style={styles.row}>
            <SmallButton label={playing ? 'Dừng' : 'Nghe'} icon="speaker" style={styles.flex} onPress={() => listen(existing)} />
            <SmallButton label="Ghi lại" icon="retry" style={styles.flex} onPress={() => void recorder.start()} />
          </View>
          {onRemoveExisting && <SmallButton label="Xoá giọng ghi" icon="trash" onPress={onRemoveExisting} />}
        </>
      ) : (
        <SmallButton label={startLabel} icon="mic" tone="coral" onPress={() => void recorder.start()} />
      )}
      {!!error && (
        <Txt size={FontSize.small} color={Colors.dangerText}>
          {error}
        </Txt>
      )}
      {blocked && <SmallButton label="Mở Cài đặt" onPress={() => Linking.openSettings().catch(() => undefined)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.field,
    borderWidth: 1.5,
    borderColor: Colors.line,
    backgroundColor: Colors.bg,
  },
  live: { borderColor: Colors.danger, backgroundColor: Colors.dangerSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.danger },
  flex: { flex: 1 },
});

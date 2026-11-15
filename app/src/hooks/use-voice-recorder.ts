import {
  type RecordingOptions,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { stopSpeaking } from '@/lib/speak';

export interface VoiceRecorder {
  recording: boolean;
  /** Số giây đã ghi (đang ghi), hoặc độ dài bản vừa ghi. */
  seconds: number;
  /** Bản ghi xong trên máy; null khi chưa ghi. */
  uri: string | null;
  error: string | null;
  /** Micro bị tắt hẳn: phải mở Cài đặt. */
  blocked: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  clear: () => void;
}

/**
 * Ghi âm một lần bấm để bắt đầu, một lần bấm để dừng (không cần giữ nút). Tự dừng ở `maxSeconds`.
 * Ghi xong trả lại loa ngoài để nghe lại được ngay.
 */
export function useVoiceRecorder(options: RecordingOptions, maxSeconds: number): VoiceRecorder {
  const [uri, setUri] = useState<string | null>(null);
  const [length, setLength] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  // Gọi cả khi bấm dừng lẫn khi tự dừng; lần nào biết độ dài thì ghi lại độ dài.
  const finished = (url: string | null, millis: number) => {
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    if (millis > 0) setLength(Math.round(millis / 1000));
    if (url) setUri(url);
  };

  // Độ dài đã ghi lần cuối thấy được, dùng khi máy tự dừng ở `maxSeconds`.
  const lastMillis = useRef(0);
  const recorder = useAudioRecorder(options, (status) => {
    if (status.hasError) setError('Ghi âm bị lỗi. Thử lại nhé.');
    if (status.isFinished) finished(status.url, lastMillis.current);
  });
  const state = useAudioRecorderState(recorder, 250);
  useEffect(() => {
    if (state.isRecording) lastMillis.current = state.durationMillis;
  }, [state.isRecording, state.durationMillis]);

  const start = async () => {
    setError(null);
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setBlocked(!permission.canAskAgain);
      setError(permission.canAskAgain ? 'Cần cho phép dùng micro để ghi.' : 'Micro đang tắt cho Hỏi Con. Mở Cài đặt để bật.');
      return;
    }
    stopSpeaking();
    setUri(null);
    setLength(0);
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: maxSeconds });
    } catch {
      setError('Chưa ghi được. Thử lại nhé.');
    }
  };

  const stop = async () => {
    const millis = state.durationMillis;
    try {
      await recorder.stop();
    } catch {
      // Đã tự dừng khi đủ thời gian.
    }
    finished(recorder.uri, millis);
  };

  return {
    recording: state.isRecording,
    seconds: state.isRecording ? Math.floor(state.durationMillis / 1000) : length,
    uri,
    error,
    blocked,
    start,
    stop,
    clear: () => {
      setUri(null);
      setLength(0);
    },
  };
}

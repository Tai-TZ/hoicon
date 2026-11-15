import { type AudioPlayer, type AudioSource, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { Linking, Platform } from 'react-native';

import { ApiError, requestSpeech } from '@/lib/api';
import type { SpeechSource, VoiceMode } from '@/types/api';

/**
 * Cho tiếng đọc ra loa ngoài kể cả khi máy gạt im lặng, và không bị chuyển sang loa nghe
 * sau khi vừa thu giọng nói.
 */
export function prepareAudio(): void {
  if (Platform.OS !== 'ios') return;
  try {
    ExpoSpeechRecognitionModule.setCategoryIOS({
      category: 'playAndRecord',
      categoryOptions: ['defaultToSpeaker', 'allowBluetooth'],
      mode: 'default',
    });
  } catch {
    // Không đặt được thì vẫn đọc bằng cấu hình mặc định.
  }
}

/** Cách đọc do người con chọn cho máy bố mẹ (`family.settings`). Máy con giữ mặc định. */
let config: { voice: VoiceMode; rate: number } = { voice: 'device', rate: 0.9 };

export function configureSpeech(next: { voice: VoiceMode; rate: number }): void {
  config = next;
}

// Giọng tiếng Việt tốt nhất có trên máy: ưu tiên bản "Nâng cao" nếu đã tải trong Cài đặt.
let voicePromise: Promise<string | undefined> | null = null;

function vietnameseVoice(): Promise<string | undefined> {
  voicePromise ??= Speech.getAvailableVoicesAsync()
    .then((voices) => {
      const vietnamese = voices.filter((v) => v.language.toLowerCase().startsWith('vi'));
      const best = vietnamese.find((v) => v.quality === Speech.VoiceQuality.Enhanced) ?? vietnamese[0];
      return best?.identifier;
    })
    .catch(() => undefined);
  return voicePromise;
}

/** Giọng có sẵn của máy: dùng khi chưa có mạng, chưa bật giọng khác, hoặc giọng kia lỗi, chậm. */
function sayOnDevice(text: string, rate: number, onEnd?: () => void): void {
  Promise.all([Speech.stop().catch(() => undefined), vietnameseVoice()]).then(([, voice]) =>
    Speech.speak(text, { language: 'vi-VN', voice, rate, onDone: onEnd, onStopped: onEnd, onError: onEnd }),
  );
}

// Câu đầu ngắn để bố mẹ nghe được sớm; phần còn lại tạo song song và phát nối tiếp.
const FIRST_PART_CHARS = 60;
const FIRST_PART_TIMEOUT_MS = 9_000;
const REST_TIMEOUT_MS = 25_000;
const SOURCE_TIMEOUT_MS = 12_000;
const PLAY_START_TIMEOUT_MS = 6_000;

function splitForSpeech(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  let head = '';
  let index = 0;
  while (index < sentences.length && head.length < FIRST_PART_CHARS) head += sentences[index++];
  const rest = sentences.slice(index).join('').trim();
  return rest ? [head.trim(), rest] : [head.trim()];
}

// Mỗi lần đọc mới hoặc stopSpeaking() tăng số này; việc đọc cũ thấy số đổi thì tự dừng.
let turn = 0;
// Bản đang phát; dừng giữa chừng thì kết thúc luôn lời hứa của nó.
let current: { player: AudioPlayer; finish: (error?: Error) => void } | null = null;

// Máy chủ chưa bật giọng (mặc định) hoặc từ chối: dùng giọng của máy một lúc, không hỏi lại mỗi câu
// để câu đầu được đọc ngay.
const SERVER_VOICE_RETRY_MS = 10 * 60 * 1000;
let serverVoiceOffUntil = 0;

function noteSpeechError(error: unknown): void {
  if (error instanceof ApiError && ['unavailable', 'forbidden', 'rate_limited'].includes(error.kind)) {
    serverVoiceOffUntil = Date.now() + SERVER_VOICE_RETRY_MS;
  }
}

function stopPlayer(): void {
  const playing = current;
  current = null;
  playing?.finish(new Error('Đã dừng'));
}

/** Phát một tệp âm thanh (có thể kèm khoá đăng nhập); xong hoặc lỗi thì lời hứa kết thúc. */
function play(source: AudioSource, onStart?: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const player = createAudioPlayer(source);
    let started = false;
    let done = false;
    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(giveUp);
      try {
        subscription.remove();
        player.pause();
        player.remove();
      } catch {
        // Player đã được giải phóng.
      }
      if (current?.player === player) current = null;
      if (error) reject(error);
      else resolve();
    };
    current = { player, finish };
    const giveUp = setTimeout(() => {
      if (!started) finish(new Error('Âm thanh tải chậm'));
    }, PLAY_START_TIMEOUT_MS);
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.playing && !started) {
        started = true;
        onStart?.();
      }
      if (status.didJustFinish) finish();
    });
    player.play();
  });
}

/** Giọng thực sự đã đọc, để màn hình hiện nhãn ("Giọng con do máy tạo" khi là 'child'). */
export type SpokenVoice = 'recording' | 'child' | 'natural' | 'device';

export interface Utterance {
  /** Chữ để đọc bằng giọng tự nhiên hoặc giọng của máy. */
  text: string;
  /** Lời nhắn, lời dặn hay câu trả lời đã lưu trên máy chủ: được phép đọc bằng giọng con (khi gia đình bật). */
  source?: SpeechSource;
  /** Giọng thật con đã ghi: phát nguyên bản, ưu tiên hơn mọi giọng tạo ra. */
  recording?: AudioSource;
}

/**
 * Đọc to; dừng câu đang đọc trước. Thứ tự: giọng thật con đã ghi → giọng con do máy tạo (chỉ cho lời con
 * viết, khi gia đình bật) → giọng tự nhiên → giọng của máy. Bước nào lỗi hay chậm thì lặng lẽ sang bước sau.
 */
export function speak(
  input: Utterance | string,
  options: { onVoice?: (voice: SpokenVoice) => void; onEnd?: () => void } = {},
): void {
  const utterance = typeof input === 'string' ? { text: input } : input;
  const { onVoice, onEnd } = options;
  const mine = ++turn;
  stopPlayer();
  Speech.stop().catch(() => undefined);

  const onDevice = (text: string) => {
    if (mine !== turn) return;
    if (!text.trim()) {
      onEnd?.();
      return;
    }
    onVoice?.('device');
    sayOnDevice(text, config.rate, onEnd);
  };

  (async () => {
    // Phát ra loa ngoài kể cả khi máy gạt im lặng.
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => undefined);

    if (utterance.recording) {
      try {
        await play(utterance.recording, () => onVoice?.('recording'));
        if (mine === turn) onEnd?.();
        return;
      } catch {
        if (mine !== turn) return;
      }
    }
    // Chỉ có bản ghi (xem trước trên máy con) mà phát lỗi: không còn gì để đọc.
    if (!utterance.text.trim()) {
      if (mine === turn) onEnd?.();
      return;
    }

    const serverVoice = config.voice !== 'device' && Date.now() >= serverVoiceOffUntil;

    if (serverVoice && config.voice === 'child' && utterance.source) {
      try {
        const result = await requestSpeech({ source: utterance.source, voice: 'child' }, SOURCE_TIMEOUT_MS);
        if (mine !== turn) return;
        await play({ uri: result.audioUrl }, () => onVoice?.(result.voice === 'child' ? 'child' : 'natural'));
        if (mine === turn) onEnd?.();
        return;
      } catch (e) {
        noteSpeechError(e);
        onDevice(utterance.text);
        return;
      }
    }

    if (!serverVoice) {
      onDevice(utterance.text);
      return;
    }

    const parts = splitForSpeech(utterance.text);
    const urls = parts.map((part, index) =>
      requestSpeech({ text: part }, index === 0 ? FIRST_PART_TIMEOUT_MS : REST_TIMEOUT_MS).then((r) => r.audioUrl),
    );
    urls.forEach((url) => url.catch(noteSpeechError));
    for (let index = 0; index < parts.length; index++) {
      try {
        const url = await urls[index];
        if (mine !== turn) return;
        await play({ uri: url }, index === 0 ? () => onVoice?.('natural') : undefined);
        if (mine !== turn) return;
      } catch {
        onDevice(parts.slice(index).join(' '));
        return;
      }
    }
    onEnd?.();
  })();
}

/**
 * Phát một bản nghe thử máy chủ vừa tạo (giọng tự nhiên dựng sẵn, giọng của chính người con).
 * `onError`: máy chủ từ chối hoặc lỗi mạng; `onEnd`: phát xong, bị dừng hoặc lỗi.
 */
export function playPreview(load: () => Promise<string>, options: { onError?: (error: unknown) => void; onEnd?: () => void } = {}): void {
  const mine = ++turn;
  stopPlayer();
  Speech.stop().catch(() => undefined);
  (async () => {
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => undefined);
      const url = await load();
      if (mine !== turn) return;
      await play({ uri: url });
    } catch (e) {
      if (mine === turn) options.onError?.(e);
    } finally {
      options.onEnd?.();
    }
  })();
}

/** Đọc một câu tuỳ ý (không bao giờ bằng giọng con). */
export function say(text: string): void {
  speak({ text });
}

/** Nghe thử giọng của máy ở một tốc độ (trang cài đặt của con). */
export function sayWithDeviceVoice(text: string, rate: number): void {
  turn++;
  stopPlayer();
  sayOnDevice(text, rate);
}

export function stopSpeaking(): void {
  turn++;
  stopPlayer();
  Speech.stop().catch(() => undefined);
}

export function call(phone: string): void {
  Linking.openURL(`tel:${phone}`).catch(() => undefined);
}

import * as Haptics from 'expo-haptics';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, StyleSheet, TextInput, View } from 'react-native';

import { SonAvatar } from '@/components/art/framed-avatar';
import { BigButton, Txt, useTextScale } from '@/components/ui';
import { Colors, Fonts, FontSize, Spacing } from '@/constants/theme';
import { useShortScreen } from '@/hooks/use-short-screen';
import { useTitles } from '@/hooks/use-titles';
import { stopSpeaking } from '@/lib/speak';

// Bố mẹ nói xong thì tự gửi sau vài giây, không bắt tìm nút Gửi.
const AUTO_SEND_SECONDS = 3;

/** Nút Nói: giọng nói thành chữ ngay trên máy, chữ hiện dần; nói xong tự gửi cho agent. */
export function ListenView({ onSend, onCancel }: { onSend: (text: string) => void; onCancel: () => void }) {
  const t = useTitles();
  // Ô chữ không dùng Txt nên tự nhân cỡ chữ con chọn cho máy bố mẹ.
  const scale = useTextScale();
  const short = useShortScreen();
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Bố mẹ từng bấm "Không cho phép": máy không hỏi lại nữa, phải bật trong Cài đặt.
  const [blocked, setBlocked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Bàn phím đang mở: bỏ bớt hình và nút phụ để chữ và nút Gửi vẫn nằm trên bàn phím.
  const [typing, setTyping] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  // Đã chạm vào ô chữ để sửa: không tự gửi nữa, chờ bấm Gửi.
  const edited = useRef(false);
  const heard = useRef('');

  useEffect(() => {
    let cancelled = false;
    stopSpeaking();
    ExpoSpeechRecognitionModule.requestPermissionsAsync()
      .then((permission) => {
        if (cancelled) return;
        if (!permission.granted) {
          const canAsk = permission.canAskAgain;
          setBlocked(!canAsk);
          setProblem(
            canAsk
              ? `Máy chưa cho ${t.child} nghe. ${t.Parent} bấm Nói lại rồi bấm Cho phép nhé.`
              : `Máy chưa cho ${t.child} nghe. ${t.Parent} bấm Mở Cài đặt, bật Micrô và Nhận dạng giọng nói nhé.`,
          );
          return;
        }
        ExpoSpeechRecognitionModule.start({
          lang: 'vi-VN',
          interimResults: true,
          // Không nghe liên tục: ngừng nói thì máy tự dừng nghe và gửi.
          continuous: false,
          iosCategory: {
            category: 'playAndRecord',
            categoryOptions: ['defaultToSpeaker', 'allowBluetooth'],
            mode: 'default',
          },
        });
      })
      .catch(() => {
        if (!cancelled) setProblem(`${t.Child} chưa nghe được. ${t.Parent} bấm Nói lại nhé.`);
      });
    return () => {
      cancelled = true;
      ExpoSpeechRecognitionModule.abort();
    };
  }, [attempt, t.child, t.Child, t.Parent]);

  useSpeechRecognitionEvent('start', () => {
    setListening(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
  });
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    if (heard.current.trim() && !edited.current) setCountdown(AUTO_SEND_SECONDS);
    else if (!heard.current.trim()) setProblem((p) => p ?? `${t.Child} chưa nghe thấy. ${t.Parent} bấm Nói lại, nói to hơn chút nhé.`);
  });
  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript;
    if (text) {
      heard.current = text;
      setTranscript(text);
      setProblem(null);
    }
  });
  useSpeechRecognitionEvent('error', (event) => {
    console.warn('[stt]', event.error, event.message);
    if (event.error === 'aborted' || event.error === 'no-speech') return;
    setProblem(
      event.error === 'service-not-allowed' || event.error === 'language-not-supported'
        ? `Máy này chưa nghe được tiếng Việt. ${t.Parent} gõ vào ô dưới, hoặc gọi ${t.child} nhé.`
        : `${t.Child} chưa nghe rõ. ${t.Parent} bấm Nói lại nhé.`,
    );
  });

  const text = transcript.trim();

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      onSend(text);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [countdown, onSend, text]);

  const stopAutoSend = () => {
    edited.current = true;
    setCountdown(null);
  };

  // Một dòng trạng thái duy nhất nói cần làm gì tiếp; không dùng màu đỏ để bố mẹ khỏi nghĩ mình làm sai.
  const status = listening
    ? `${t.Child} đang nghe ${t.parent}…`
    : countdown !== null
      ? `${t.Child} xem ngay sau ${countdown} giây…`
      : text
        ? `${t.Parent} bấm Gửi để ${t.child} xem nhé`
        : (problem ?? `${t.Parent} bấm Nói lại để nói nhé`);

  const restart = () => {
    Keyboard.dismiss();
    edited.current = false;
    heard.current = '';
    setCountdown(null);
    setProblem(null);
    setTranscript('');
    setAttempt((n) => n + 1);
  };

  const send = () => {
    if (!text) return;
    setCountdown(null);
    ExpoSpeechRecognitionModule.abort();
    onSend(text);
  };

  // Máy nhỏ mà bàn phím đang mở thì chỉ đủ chỗ cho một nút: có chữ là Gửi, chưa có là Quay lại.
  const oneButton = typing && short;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Spacing.two}>
      {/* Theo bản mẫu: dòng trạng thái nhỏ, nhân vật ở giữa, lời bố mẹ nói hiện to bên dưới, không khung. */}
      <View style={styles.top}>
        <Txt size={FontSize.parentBody} color={Colors.textMuted} center>
          {status}
        </Txt>
        {/* Lời hướng dẫn mở Cài đặt dài: máy nhỏ nhường chỗ của hình cho chữ và nút. */}
        {!typing && !(blocked && short) && <SonAvatar size={short ? 120 : 240} mood={listening ? 'listening' : 'idle'} />}
      </View>

      <TextInput
        value={transcript}
        onChangeText={(value) => {
          heard.current = value;
          setTranscript(value);
        }}
        onFocus={() => {
          setTyping(true);
          stopAutoSend();
          ExpoSpeechRecognitionModule.stop();
        }}
        onBlur={() => setTyping(false)}
        multiline
        // Phím xuống dòng thành phím Gửi: câu hỏi ngắn, không cần xuống dòng.
        submitBehavior="submit"
        returnKeyType="send"
        onSubmitEditing={send}
        maxFontSizeMultiplier={1.15}
        placeholder={listening ? `${t.Parent} cứ nói, nói xong ${t.child} tự xem…` : `${t.Parent} cần hỏi gì cứ nói nhé`}
        placeholderTextColor={Colors.hint}
        style={[styles.transcript, { fontSize: FontSize.heading * scale, lineHeight: Math.round(FontSize.heading * scale * 1.35) }]}
      />

      <View style={styles.buttons}>
        {/* Chưa có chữ thì không hiện nút Gửi: ít nút hơn, đỡ phải chọn. */}
        {text ? (
          <BigButton label={countdown !== null ? 'Gửi ngay' : 'Gửi'} icon="send" height={100} fontSize={32} onPress={send} />
        ) : (
          !listening &&
          !oneButton &&
          (blocked ? (
            <BigButton label="Mở Cài đặt" icon="mic" tone="coral" height={100} fontSize={32} onPress={() => Linking.openSettings().catch(() => undefined)} />
          ) : (
            <BigButton label="Nói lại" icon="mic" tone="coral" height={100} fontSize={32} onPress={restart} />
          ))
        )}
        {!(oneButton && text) && (
          <View style={styles.row}>
            {!!text && <BigButton label="Nói lại" icon="mic" tone="coral" height={80} disabled={listening} style={styles.half} onPress={restart} />}
            <BigButton label="Quay lại" tone="paper" height={80} style={styles.half} onPress={onCancel} />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: Spacing.three },
  top: { alignItems: 'center', gap: Spacing.one },
  transcript: {
    flex: 1,
    minHeight: 90,
    paddingHorizontal: Spacing.two,
    fontFamily: Fonts.semibold,
    fontSize: FontSize.heading,
    lineHeight: 38,
    color: Colors.text,
    textAlign: 'center',
    textAlignVertical: 'top',
  },
  buttons: { gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  half: { flex: 1 },
});

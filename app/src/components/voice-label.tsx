import { Chip } from '@/components/ui';
import { Colors, FontSize } from '@/constants/theme';
import type { Titles } from '@/lib/honorific';
import type { SpokenVoice } from '@/lib/speak';

/**
 * Nhãn cho biết giọng vừa đọc. Giọng con do máy tạo bắt buộc phải ghi rõ: một giọng quen
 * chưa chắc là người thật (bài học chống giả giọng).
 */
export function VoiceLabel({ voice, t, size = FontSize.sub }: { voice: SpokenVoice | null; t: Titles; size?: number }) {
  if (voice === 'child') {
    return <Chip label={`Giọng ${t.child} do máy tạo`} icon="info" size={size} color={Colors.textMuted} />;
  }
  if (voice === 'recording') {
    return <Chip label={`Giọng thật ${t.child} đã ghi`} icon="mic" size={size} color={Colors.primary} border={Colors.primary} />;
  }
  return null;
}

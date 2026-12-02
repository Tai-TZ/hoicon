import type { Family, FamilySettings, Member, MemberSettings } from '@/types/api';

export const DEFAULT_FAMILY_SETTINGS: FamilySettings = {
  voice: 'device',
  child_voice_member_id: null,
  child_voice_for_answers: false,
  speech_rate: 0.9,
  text_scale: 1,
  forward_unanswered: true,
  natural_voice: null,
  own_voice_for_replies: true,
  checkin_enabled: true,
  checkin_time: '09:00',
  checkin_deadline: '12:00',
  dose_check_enabled: true,
  dose_grace_minutes: 120,
  duty_enabled: false,
  duty_order: [],
  duty_rotate_weekly: false,
  handoff_minutes: 30,
};

/** Cỡ chữ trên máy bố mẹ. */
export const TEXT_SCALES = [
  { value: 1, label: 'Vừa' },
  { value: 1.15, label: 'Lớn' },
  { value: 1.3, label: 'Rất lớn' },
] as const;

/** Tốc độ giọng của máy: 0.7–1.3, mỗi bước 0.1. */
export const SPEECH_RATE = { min: 0.7, max: 1.3, step: 0.1 } as const;

export function speechRateLabel(rate: number): string {
  if (rate < 0.85) return 'Chậm';
  if (rate < 0.95) return 'Hơi chậm';
  if (rate < 1.05) return 'Bình thường';
  if (rate < 1.15) return 'Hơi nhanh';
  return 'Nhanh';
}

/** Cài đặt của gia đình, điền giá trị mặc định cho bản lưu cũ trên máy chưa có trường này. */
export function familySettingsOf(family: Family | null): FamilySettings {
  return { ...DEFAULT_FAMILY_SETTINGS, ...family?.settings };
}

export function memberSettingsOf(member: Member | null): MemberSettings {
  return { quiet_start: null, quiet_end: null, digest_enabled: true, digest_time: '20:00', ...member?.settings };
}

import type { SymbolViewProps } from 'expo-symbols';

/**
 * Biểu tượng dùng trong app: tên SF Symbol cho iPhone và Material Symbol cho Android.
 * Gọi theo tên chung (`mic`, `phone`…) để hai nền tảng luôn có hình.
 */
export const Icons = {
  mic: { ios: 'mic.fill', android: 'mic' },
  camera: { ios: 'camera.fill', android: 'photo_camera' },
  photo: { ios: 'photo.fill', android: 'image' },
  phone: { ios: 'phone.fill', android: 'call' },
  speaker: { ios: 'speaker.wave.2.fill', android: 'volume_up' },
  send: { ios: 'paperplane.fill', android: 'send' },
  retry: { ios: 'arrow.clockwise', android: 'refresh' },
  back: { ios: 'arrow.uturn.left', android: 'undo' },
  check: { ios: 'checkmark', android: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  pill: { ios: 'pills.fill', android: 'medication' },
  bell: { ios: 'bell.fill', android: 'notifications' },
  bellOff: { ios: 'bell.slash.fill', android: 'notifications_off' },
  shield: { ios: 'shield.lefthalf.filled', android: 'shield' },
  family: { ios: 'person.2.fill', android: 'group' },
  person: { ios: 'person.fill', android: 'person' },
  parents: { ios: 'figure.2', android: 'elderly' },
  plus: { ios: 'plus', android: 'add' },
  trash: { ios: 'trash', android: 'delete' },
  link: { ios: 'link', android: 'link' },
  search: { ios: 'magnifyingglass', android: 'search' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  lock: { ios: 'lock.fill', android: 'lock' },
  key: { ios: 'key.fill', android: 'key' },
  backspace: { ios: 'delete.left', android: 'backspace' },
  edit: { ios: 'pencil', android: 'edit' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  eye: { ios: 'eye.fill', android: 'visibility' },
  thumbUp: { ios: 'hand.thumbsup.fill', android: 'thumb_up' },
  thumbDown: { ios: 'hand.thumbsdown.fill', android: 'thumb_down' },
  megaphone: { ios: 'megaphone.fill', android: 'campaign' },
  clock: { ios: 'clock.fill', android: 'schedule' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  info: { ios: 'info.circle.fill', android: 'info' },
  heart: { ios: 'heart.fill', android: 'favorite' },
  settings: { ios: 'gearshape.fill', android: 'settings' },
  note: { ios: 'text.bubble.fill', android: 'question_answer' },
  voice: { ios: 'waveform', android: 'record_voice_over' },
  textSize: { ios: 'textformat.size', android: 'text_fields' },
  arrowUp: { ios: 'arrow.up', android: 'arrow_upward' },
  arrowDown: { ios: 'arrow.down', android: 'arrow_downward' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  contacts: { ios: 'person.crop.circle.badge.checkmark', android: 'contacts' },
  medical: { ios: 'cross.case.fill', android: 'medical_information' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof Icons;

/** Phong cách đã chốt: giấy kem, nét mực, in riso hai màu (xanh ngọc + cam san hô). */
import type { ViewStyle } from 'react-native';

import type { Risk } from '@/types/api';

export const Colors = {
  bg: '#FBF6EE',
  surface: '#FFFFFF',
  text: '#1D2B3A',
  textMuted: '#5B514A',
  primary: '#0B6E69',
  primarySoft: '#DDF1EE',
  teal: '#8ED6CC',
  coral: '#FF9E80',
  coralSoft: '#FFE7DD',
  danger: '#B42318',
  dangerSoft: '#FDECEC',
  dangerText: '#9F1D1D',
  warn: '#B25E09',
  warnSoft: '#FFF1CC',
  warnText: '#6B4500',
  safe: '#0B6E69',
  safeSoft: '#E1F3EA',
  safeText: '#0B4F4B',
  white: '#FFFFFF',
  hint: '#8E8780',
  line: '#D9D3C8',
  overlay: 'rgba(29, 43, 58, 0.55)',
  // Màu da của nhân vật (chỉ dùng trong hình vẽ).
  skin: '#FFD8BE',
  // Sỏi trang trí: xanh ngọc sẫm hơn màu chính một chút, như mực in đè.
  pebble: '#0A5A55',
} as const;

export const Fonts = {
  regular: 'BeVietnamPro_500Medium',
  semibold: 'BeVietnamPro_600SemiBold',
  bold: 'BeVietnamPro_800ExtraBold',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const FontSize = {
  small: 14,
  body: 17,
  sub: 19,
  parentBody: 22,
  parentLarge: 26,
  heading: 28,
  title: 36,
  // Giờ uống thuốc, tên app ở màn hình chào.
  display: 44,
  // Mã ghép máy và phím số cho người lớn tuổi.
  code: 56,
} as const;

/** Chiều cao tối thiểu của vùng bấm. Máy bố mẹ dùng cỡ lớn vì tay hay run, mắt kém. */
export const Touch = {
  min: 48,
  child: 52,
  parent: 76,
  parentMain: 96,
} as const;

/** Máy thấp hơn mức này (iPhone SE, máy mini cũ) thì màn hình bố mẹ thu bớt phần trang trí để các nút vẫn hiện đủ. */
export const SHORT_SCREEN = 700;

export const Radius = { card: 28, field: 16, button: 999, pill: 999 } as const;

/** Khung mềm theo bản mẫu đã chốt: viền mảnh màu giấy sẫm, bo tròn, không bóng. */
export const frame: ViewStyle = {
  borderWidth: 1.5,
  borderColor: Colors.line,
  borderRadius: Radius.card,
};

/**
 * Bản in riso theo icon app: giọt bạc hà mềm sau khung tròn, khe kem, viền mực sắc, nền đào bên trong,
 * vài viên sỏi xanh sẫm và chấm cam in đè (chỗ chồng màu sẫm lại nhờ phép nhân màu, không thêm màu mới).
 * Số đo nét tính trong khung vẽ 200 đơn vị của hình minh hoạ.
 */
export const Riso = {
  blob: Colors.teal,
  peach: Colors.coralSoft,
  pebble: Colors.pebble,
  dot: Colors.coral,
  ink: Colors.text,
  paper: Colors.bg,
  /** Độ đậm khi in đè (sỏi, nhãn dạng con dấu). */
  overprint: 0.88,
  /** Nét mực của khung và nhân vật. */
  outline: 2.4,
  /** Vòng kem giữa giọt bạc hà và viền mực. */
  gap: 4,
  /** Nhãn mức nguy hiểm đóng như con dấu: nghiêng nhẹ, lớp màu lệch phía sau. */
  stampTilt: '-2.5deg',
  stampOffset: 2.5,
  stampUnder: 0.35,
} as const;

export const RiskTheme: Record<Risk, { label: string; solid: string; soft: string; text: string }> = {
  red: { label: 'NGUY HIỂM', solid: Colors.danger, soft: Colors.dangerSoft, text: Colors.dangerText },
  yellow: { label: 'CẦN CHÚ Ý', solid: Colors.warn, soft: Colors.warnSoft, text: Colors.warnText },
  green: { label: 'AN TOÀN', solid: Colors.safe, soft: Colors.safeSoft, text: Colors.safeText },
};

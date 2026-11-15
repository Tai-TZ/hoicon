import type { Titles } from '@/lib/honorific';

/**
 * Gợi ý câu bố mẹ hay hỏi, để người con viết sẵn lời dặn. Không gợi ý thứ nhạy cảm
 * (mật khẩu, mã OTP, số thẻ ngân hàng).
 */
export function noteSuggestions(t: Pick<Titles, 'child'>): string[] {
  return [
    'Thuốc huyết áp uống lúc nào',
    'Số điện thoại bác sĩ quen',
    `Cách gọi video cho ${t.child}`,
    'Khi có người lạ gọi xin tiền thì làm gì',
    'Mất điện, hỏng nước thì gọi ai',
    `Khi nào ${t.child} về thăm nhà`,
  ];
}

/** So câu hỏi bỏ qua hoa thường, dấu câu và khoảng trắng thừa. */
export function sameQuestion(a: string, b: string): boolean {
  const plain = (s: string) =>
    s
      .toLocaleLowerCase('vi')
      .replace(/[?.!,]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  return plain(a) === plain(b);
}

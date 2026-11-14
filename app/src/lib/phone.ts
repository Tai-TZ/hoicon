/**
 * Kiểm tra sơ bộ số điện thoại người dùng gõ, để báo sai ngay trên máy.
 * Máy chủ mới là nơi chuẩn hoá và kiểm tra chính xác (trả 422 nếu không phải số Việt Nam).
 */
export function looksLikePhone(input: string): boolean {
  const digits = input.replace(/[\s.\-()]/g, '');
  return /^(\+?84|0)\d{8,10}$/.test(digits);
}

/** Bỏ trống thì gửi null; có chữ thì gửi nguyên văn cho máy chủ chuẩn hoá. */
export function phoneOrNull(input: string): string | null {
  const value = input.trim();
  return value ? value : null;
}

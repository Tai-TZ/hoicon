/** Mã ngẫu nhiên dạng UUID v4, dùng làm mã chống trùng cho mỗi câu hỏi (không dùng cho bảo mật). */
export function uuid(): string {
  const native = globalThis.crypto?.randomUUID?.();
  if (native) return native;
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += '-';
    else if (i === 14) out += '4';
    else if (i === 19) out += hex[8 + Math.floor(Math.random() * 4)];
    else out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

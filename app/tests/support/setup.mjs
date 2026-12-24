// Chạy thẳng file .ts trong src bằng Node, không cần thư viện test: hiểu đường dẫn "@/..." và thay phần
// chỉ có trên điện thoại (AsyncStorage) và phần gọi máy chủ bằng bản giả.
import { registerHooks } from 'node:module';

const SRC = new URL('../../src/', import.meta.url);
const FAKES = {
  '@react-native-async-storage/async-storage': new URL('./fake-storage.mjs', import.meta.url).href,
  '@/lib/api': new URL('./fake-api.mjs', import.meta.url).href,
};

registerHooks({
  resolve(specifier, context, next) {
    if (FAKES[specifier]) return { url: FAKES[specifier], shortCircuit: true };
    if (!specifier.startsWith('@/')) return next(specifier, context);
    const [path, copy] = specifier.slice(2).split('?');
    const url = new URL(`${path}.ts`, SRC);
    if (copy) url.search = copy;
    return { url: url.href, format: 'module-typescript', shortCircuit: true };
  },
});

let copies = 0;

/** Nạp một bản mới của module, như khi đóng hẳn app rồi mở lại: biến trong module trở về ban đầu. */
export const freshImport = (specifier) => import(`${specifier}?copy=${++copies}`);

/** Một chốt chặn: `wait` chỉ xong khi gọi `open()`. Dùng để dừng giữa lúc đang gửi hay đang đọc. */
export function gate() {
  let open;
  const wait = new Promise((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

/** Cho mọi việc đang chờ (promise) chạy tới chỗ dừng kế tiếp. */
export const settle = () => new Promise((resolve) => setImmediate(resolve));

import { File, Paths } from 'expo-file-system';

import { fetchFamilyExport } from '@/lib/api';

const FILE_NAME = 'du-lieu-gia-dinh-hoi-con.html';

function exportFile(): File {
  return new File(Paths.cache, FILE_NAME);
}

/**
 * Tải dữ liệu gia đình rồi mở bằng trình xem của máy; người con lưu, in hoặc gửi đi từ đó.
 * Trả về false khi máy không có ứng dụng nào mở được tệp.
 */
export async function openFamilyExport(): Promise<boolean> {
  const page = await fetchFamilyExport();
  clearFamilyExport();
  const file = exportFile();
  await file.write(page);
  if (!(await file.canPreview())) {
    clearFamilyExport();
    return false;
  }
  await file.preview({ title: 'Dữ liệu gia đình' });
  return true;
}

/**
 * Xoá bản tạm trong app. Gọi khi mở app và khi máy rời gia đình, vì tệp có thông tin sức khoẻ.
 * Không xoá ngay sau khi mở: trình xem của máy vẫn đang đọc tệp.
 */
export function clearFamilyExport(): void {
  try {
    const file = exportFile();
    if (file.exists) file.delete();
  } catch {
    // Hệ thống đã tự dọn bộ nhớ tạm.
  }
}

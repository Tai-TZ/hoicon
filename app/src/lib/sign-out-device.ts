import { Alert } from 'react-native';

import { ApiError, errorMessage, signOutDevice } from '@/lib/api';

/**
 * Báo máy chủ gỡ máy này khỏi gia đình rồi xoá dữ liệu trên máy.
 * Mất mạng thì không xoá gì và báo thử lại, để máy chủ không còn giữ một máy "ma".
 */
export async function signOutThisDevice(signOut: () => Promise<void>): Promise<boolean> {
  try {
    await signOutDevice();
  } catch (e) {
    // 401: máy đã bị gỡ từ trước, phiên đăng nhập tự xoá.
    if (e instanceof ApiError && e.kind === 'unauthorized') return true;
    Alert.alert('Chưa rời được', errorMessage(e));
    return false;
  }
  await signOut();
  return true;
}

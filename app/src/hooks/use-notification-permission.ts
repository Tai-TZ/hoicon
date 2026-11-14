import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import {
  notificationPermission,
  type PermissionState,
  registerPushToken,
  requestNotificationPermission,
} from '@/lib/notifications';

/**
 * Quyền thông báo của máy (null khi đang đọc). Đọc lại mỗi lần quay về app,
 * vì người dùng có thể vừa bật trong Cài đặt.
 */
export function useNotificationPermission(): {
  permission: PermissionState | null;
  request: () => Promise<PermissionState>;
} {
  const [permission, setPermission] = useState<PermissionState | null>(null);

  useEffect(() => {
    const check = () => {
      notificationPermission()
        .then(setPermission)
        .catch(() => setPermission('denied'));
    };
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);

  const request = useCallback(async () => {
    const next = await requestNotificationPermission().catch((): PermissionState => 'denied');
    setPermission(next);
    if (next === 'granted') registerPushToken();
    return next;
  }, []);

  return { permission, request };
}

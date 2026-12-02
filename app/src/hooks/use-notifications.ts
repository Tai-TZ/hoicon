import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { hasRegisteredPushToken, pushDataOf, registerPushToken } from '@/lib/notifications';
import type { PushData } from '@/types/api';

/** Gọi `onTap` khi người dùng bấm vào một thông báo, kể cả thông báo đã mở app từ lúc app đang tắt. */
export function useNotificationTaps(onTap: (data: PushData) => void): void {
  const handler = useRef(onTap);
  useEffect(() => {
    handler.current = onTap;
  });

  useEffect(() => {
    const handle = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      // Xoá để lần mở sau không mở lại đúng màn hình này.
      Notifications.clearLastNotificationResponse();
      const data = pushDataOf(response.notification.request.content.data);
      if (data) handler.current(data);
    };
    handle(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  }, []);
}

/**
 * Gọi `onAction` khi người dùng bấm nút `actionId` ngay trên thông báo (ví dụ "Đã uống"), kể cả khi nút đó
 * mở app từ lúc app đang tắt. `firedAt` là lúc thông báo hiện (ms), để biết lời nhắc thuộc ngày nào.
 */
export function useNotificationAction(actionId: string, onAction: (data: PushData, firedAt: number) => void): void {
  const handler = useRef(onAction);
  useEffect(() => {
    handler.current = onAction;
  });

  useEffect(() => {
    const handle = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== actionId) return;
      Notifications.clearLastNotificationResponse();
      const data = pushDataOf(response.notification.request.content.data);
      if (data) handler.current(data, response.notification.date);
    };
    handle(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  }, [actionId]);
}

/** Gọi `onReceive` khi có thông báo tới trong lúc app đang mở. */
export function useNotificationReceived(onReceive: (data: PushData) => void): void {
  const handler = useRef(onReceive);
  useEffect(() => {
    handler.current = onReceive;
  });

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const data = pushDataOf(notification.request.content.data);
      if (data) handler.current(data);
    });
    return () => subscription.remove();
  }, []);
}

/**
 * Gửi mã nhận thông báo đẩy khi vào app và khi mã đổi. Quay lại app mà vẫn chưa gửi được
 * (ví dụ vừa bật thông báo trong Cài đặt) thì thử lại.
 */
export function usePushRegistration(): void {
  useEffect(() => {
    registerPushToken();
    const tokenSubscription = Notifications.addPushTokenListener(() => {
      registerPushToken();
    });
    const appSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !hasRegisteredPushToken()) registerPushToken();
    });
    return () => {
      tokenSubscription.remove();
      appSubscription.remove();
    };
  }, []);
}

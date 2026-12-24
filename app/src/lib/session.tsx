import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError, getMe, setAuthToken, setUnauthorizedHandler } from '@/lib/api';
import { bloodPressureStore } from '@/lib/blood-pressure';
import { clearCheckins } from '@/lib/checkins';
import { clearFamilyExport } from '@/lib/family-export';
import { clearFamilyInfo } from '@/lib/family-info';
import { medicationStore } from '@/lib/medications';
import { clearPressureOutbox } from '@/lib/pressure-outbox';
import { clearNoteCache } from '@/lib/notes';
import { clearLocalNotifications } from '@/lib/notifications';
import { clearReplies } from '@/lib/recent-replies';
import { clearScamLesson } from '@/lib/scam-lesson';
import { clearSentReplies } from '@/lib/sent-replies';
import { DEFAULT_FAMILY_SETTINGS } from '@/lib/settings';
import { configureSpeech, stopSpeaking } from '@/lib/speak';
import { LEGACY_KEYS, SECURE_TOKEN_KEY, StorageKeys } from '@/lib/storage-keys';
import type { Family, Me, Member, Session } from '@/types/api';

/**
 * loading: đang đọc khoá trên máy. signedOut: chưa vào gia đình nào (màn hình bắt đầu).
 * unreachable: có khoá nhưng chưa tải được thông tin gia đình lần nào (mất mạng lần đầu mở).
 */
export type SessionStatus = 'loading' | 'signedOut' | 'unreachable' | 'signedIn';

type State = { status: Exclude<SessionStatus, 'signedIn'> } | { status: 'signedIn'; me: Me };

interface SessionValue {
  status: SessionStatus;
  me: Me | null;
  family: Family | null;
  /** Người đang dùng máy này. */
  member: Member | null;
  members: Member[];
  /** Lưu phiên vừa nhận (tạo gia đình hoặc nhập mã ghép). */
  signIn(session: Session): Promise<void>;
  /** Xoá mọi dữ liệu của gia đình trên máy này. Không gọi máy chủ (xem `signOutDevice`). */
  signOut(): Promise<void>;
  /** Tải lại `/me`: tên, cách xưng hô, số điện thoại, máy đã ghép. */
  refresh(): Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

// Mở lại app thì tải lại thông tin gia đình (cài đặt con đổi từ xa), nhưng không quá thường xuyên.
const REFRESH_ON_FOREGROUND_MS = 15_000;

async function readCachedMe(): Promise<Me | null> {
  try {
    const raw = await AsyncStorage.getItem(StorageKeys.me);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

function cacheMe(me: Me): void {
  AsyncStorage.setItem(StorageKeys.me, JSON.stringify(me)).catch(() => undefined);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  // Tăng mỗi lần vào hoặc rời gia đình: kết quả `/me` của phiên cũ về muộn thì bỏ qua.
  const generation = useRef(0);
  const lastRefresh = useRef(0);

  const refresh = useCallback(async () => {
    const mine = generation.current;
    lastRefresh.current = Date.now();
    try {
      const me = await getMe();
      if (mine !== generation.current) return;
      cacheMe(me);
      setState({ status: 'signedIn', me });
    } catch (e) {
      if (mine !== generation.current) return;
      // 401 đã được xử lý bằng signOut (setUnauthorizedHandler bên dưới).
      if (e instanceof ApiError && e.kind === 'unauthorized') return;
      setState((prev) => (prev.status === 'signedIn' ? prev : { status: 'unreachable' }));
    }
  }, []);

  const signOut = useCallback(async () => {
    generation.current++;
    setAuthToken(null);
    stopSpeaking();
    configureSpeech({ voice: 'device', rate: DEFAULT_FAMILY_SETTINGS.speech_rate });
    clearReplies();
    medicationStore.clear();
    clearFamilyInfo();
    clearCheckins();
    bloodPressureStore.clear();
    clearPressureOutbox();
    clearScamLesson();
    clearNoteCache();
    clearSentReplies();
    clearFamilyExport();
    await Promise.allSettled([
      SecureStore.deleteItemAsync(SECURE_TOKEN_KEY),
      AsyncStorage.multiRemove(Object.values(StorageKeys)),
      clearLocalNotifications(),
      // Ảnh tin nhắn, đơn thuốc là dữ liệu riêng tư: không để lại trên máy.
      Image.clearMemoryCache(),
      Image.clearDiskCache(),
    ]);
    setState({ status: 'signedOut' });
  }, []);

  const signIn = useCallback(
    async (session: Session) => {
      generation.current++;
      await SecureStore.setItemAsync(SECURE_TOKEN_KEY, session.token);
      setAuthToken(session.token);
      const me: Me = { member: session.member, family: session.family, members: [session.member] };
      cacheMe(me);
      setState({ status: 'signedIn', me });
      // Lấy đủ danh sách người trong gia đình (số điện thoại để gọi).
      await refresh();
    },
    [refresh],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut().catch(() => undefined);
    });
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      AsyncStorage.multiRemove(LEGACY_KEYS).catch(() => undefined);
      clearFamilyExport();
      const token = await SecureStore.getItemAsync(SECURE_TOKEN_KEY).catch(() => null);
      if (cancelled) return;
      if (!token) {
        setState({ status: 'signedOut' });
        return;
      }
      setAuthToken(token);
      // Có bản sao thì vào ngay (mất mạng vẫn dùng được), rồi tải bản mới ở nền.
      const cached = await readCachedMe();
      if (cancelled) return;
      if (cached) setState({ status: 'signedIn', me: cached });
      await refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || Date.now() - lastRefresh.current < REFRESH_ON_FOREGROUND_MS) return;
      refresh().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [refresh]);

  const value = useMemo<SessionValue>(() => {
    const me = state.status === 'signedIn' ? state.me : null;
    return {
      status: state.status,
      me,
      family: me?.family ?? null,
      member: me?.member ?? null,
      members: me?.members ?? [],
      signIn,
      signOut,
      refresh,
    };
  }, [state, signIn, signOut, refresh]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession phải nằm trong SessionProvider');
  return value;
}

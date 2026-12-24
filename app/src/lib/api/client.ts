import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { Platform as ApiPlatform } from '@/types/api';

const BACKEND_PORT = 8000;
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Địa chỉ backend:
 * - Có EXPO_PUBLIC_API_URL (file .env) thì dùng nó. Bản Release bắt buộc phải có,
 *   vì giá trị được đóng cứng vào app lúc build.
 * - Khi dev, mặc định gọi tới máy đang chạy Metro (cũng là máy chạy backend),
 *   nên simulator và điện thoại thật cùng wifi đều gọi được mà không cần cấu hình.
 */
function resolveApiBase(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');
  const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${metroHost ?? 'localhost'}:${BACKEND_PORT}`;
}

const API_BASE = resolveApiBase();
const API_V1 = `${API_BASE}/api/v1`;

export const PLATFORM: ApiPlatform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'unavailable'
  | 'invalid'
  | 'not_found'
  | 'server';

/** Lỗi khi gọi backend. `message` luôn là câu tiếng Việt hiện được cho người dùng. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind: ApiErrorKind,
    readonly status: number = 0,
    /** Số giây nên chờ trước khi thử lại (khi bị giới hạn lượt). */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Khoá đăng nhập của máy này. Phiên đăng nhập (session.tsx) đặt và xoá giá trị này.
let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function hasAuthToken(): boolean {
  return authToken !== null;
}

/** Gọi khi backend báo khoá không còn hiệu lực (máy bị đăng xuất, gia đình đã xoá). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

function authHeaders(): Record<string, string> {
  return authToken ? { Authorization: `Bearer ${authToken}` } : {};
}

/** Ghép đường dẫn tương đối của backend (ảnh, âm thanh) thành địa chỉ đầy đủ. */
export function resolveUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return path.startsWith('/') ? `${API_BASE}${path}` : `${API_V1}/${path}`;
}

/** Địa chỉ một tệp riêng của gia đình (ảnh, giọng ghi âm) kèm khoá đăng nhập để tải. */
export function authedSource(path: string): { uri: string; headers: Record<string, string> } {
  return { uri: resolveUrl(path), headers: authHeaders() };
}

type Query = Record<string, string | number | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  timeoutMs?: number;
  /** Mặc định máy chủ trả JSON; 'text' cho trang dữ liệu gia đình. */
  as?: 'json' | 'text';
}

function withQuery(path: string, query?: Query): string {
  const parts = Object.entries(query ?? {})
    .filter((entry): entry is [string, string | number] => entry[1] !== null && entry[1] !== undefined && entry[1] !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length ? `${path}?${parts.join('&')}` : path;
}

async function readDetail(res: Response): Promise<string | null> {
  try {
    const body: unknown = await res.json();
    if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') return body.detail;
  } catch {
    // Body không phải JSON: dùng câu chung bên dưới.
  }
  return null;
}

function waitLabel(seconds: number | null): string {
  if (!seconds || seconds < 60) return 'một lát';
  return `khoảng ${Math.ceil(seconds / 60)} phút`;
}

async function toError(res: Response): Promise<ApiError> {
  const detail = await readDetail(res);
  switch (res.status) {
    case 401:
      return new ApiError('Máy này không còn trong gia đình.', 'unauthorized', 401);
    case 403:
      return new ApiError(detail ?? 'Máy này không làm được việc này.', 'forbidden', 403);
    case 404:
      return new ApiError(detail ?? 'Không tìm thấy, có thể đã bị xoá.', 'not_found', 404);
    case 429: {
      const retryAfter = Number(res.headers.get('Retry-After'));
      const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
      return new ApiError(`Đang hỏi hơi nhiều. Chờ ${waitLabel(seconds)} rồi thử lại nhé.`, 'rate_limited', 429, seconds);
    }
    case 503:
      return new ApiError(detail ?? 'Máy chủ đang bận. Thử lại sau ít phút nhé.', 'unavailable', 503);
    default:
      if (res.status >= 400 && res.status < 500) {
        return new ApiError(detail ?? 'Thông tin chưa đúng. Kiểm tra lại nhé.', 'invalid', res.status);
      }
      return new ApiError(detail ?? 'Máy chủ đang bận. Thử lại sau ít phút nhé.', 'server', res.status);
  }
}

/**
 * Gọi API v1: tự gắn khoá đăng nhập, hết giờ thì huỷ, đổi mọi lỗi thành `ApiError` có câu tiếng Việt.
 * 401 khi đang có khoá: báo cho phiên đăng nhập để xoá khoá và quay về màn hình bắt đầu.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, timeoutMs = DEFAULT_TIMEOUT_MS, as = 'json' } = options;
  const token = authToken;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(withQuery(`${API_V1}${path}`, query), {
      method,
      headers: {
        Accept: as === 'text' ? 'text/html, application/json' : 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      const error = await toError(res);
      // Chỉ đăng xuất khi chính khoá đang dùng bị từ chối, không phải khoá cũ của lần gọi trước.
      if (error.kind === 'unauthorized' && token && token === authToken) onUnauthorized?.();
      throw error;
    }
    if (res.status === 204) return undefined as T;
    return (await (as === 'text' ? res.text() : res.json())) as T;
  } catch (e) {
    if (e instanceof ApiError) {
      if (__DEV__) console.warn(`[api] ${method} ${path} → ${e.status} ${e.message}`);
      throw e;
    }
    if (controller.signal.aborted || (e instanceof Error && e.name === 'AbortError')) {
      throw new ApiError('Mạng đang chậm, chưa có câu trả lời. Thử lại nhé.', 'timeout');
    }
    if (__DEV__) console.warn(`[api] ${method} ${path} → không kết nối được ${API_BASE}`, e);
    throw new ApiError('Chưa kết nối được. Kiểm tra mạng rồi thử lại nhé.', 'network');
  } finally {
    clearTimeout(timer);
  }
}

/** Câu báo lỗi cho người dùng từ một lỗi bất kỳ. */
export function errorMessage(error: unknown, fallback = 'Có lỗi xảy ra. Thử lại nhé.'): string {
  return error instanceof ApiError ? error.message : fallback;
}

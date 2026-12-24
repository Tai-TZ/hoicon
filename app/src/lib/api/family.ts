import { PLATFORM, request } from '@/lib/api/client';
import type {
  ChildTitle,
  Family,
  FamilySettings,
  Me,
  Member,
  MemberSettings,
  PairingCode,
  ParentTitle,
  Role,
  Session,
} from '@/types/api';

export interface NewFamily {
  child_name: string;
  parent_title: ParentTitle;
  child_title: ChildTitle;
  parent_name?: string;
  child_phone?: string | null;
  parent_phone?: string | null;
}

/** Người con tạo gia đình; trả phiên đăng nhập của người con. Máy chủ tạo sẵn thành viên bố mẹ (chưa có máy). */
export function createFamily(input: NewFamily): Promise<Session> {
  return request<Session>('/families', {
    method: 'POST',
    body: { ...input, platform: PLATFORM, accept_privacy: true },
  });
}

/** Nhập mã ghép 6 số: trả phiên đăng nhập của người mà mã được tạo cho. */
export function pairDevice(code: string): Promise<Session> {
  return request<Session>('/pair', { method: 'POST', body: { code, platform: PLATFORM } });
}

export function getMe(): Promise<Me> {
  return request<Me>('/me');
}

export function updateFamily(input: { parent_title?: ParentTitle; child_title?: ChildTitle }): Promise<Family> {
  return request<Family>('/family', { method: 'PATCH', body: input });
}

/** Cài đặt chung (giọng đọc, tốc độ, cỡ chữ trên máy bố mẹ…). 422 khi chọn giọng con mà chưa có giọng sẵn sàng. */
export function updateFamilySettings(input: Partial<FamilySettings>): Promise<Family> {
  return request<Family>('/family/settings', { method: 'PATCH', body: input });
}

/** Cài đặt riêng của người đang dùng máy (giờ yên lặng). */
export function updateMySettings(input: Partial<MemberSettings>): Promise<Member> {
  return request<Member>('/members/me/settings', { method: 'PATCH', body: input });
}

/** Xoá gia đình và toàn bộ dữ liệu. Mọi máy trong gia đình bị đăng xuất. */
export function deleteFamily(): Promise<void> {
  return request<void>('/family', { method: 'DELETE' });
}

export function addMember(input: { role: Role; display_name: string; title?: ParentTitle; phone?: string | null }): Promise<Member> {
  return request<Member>('/members', { method: 'POST', body: input });
}

export function updateMember(
  id: string,
  input: { display_name?: string; title?: ParentTitle; phone?: string | null },
): Promise<Member> {
  return request<Member>(`/members/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });
}

export function removeMember(id: string): Promise<void> {
  return request<void>(`/members/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Mã ghép máy cho một thành viên: dùng một lần, hết hạn sau 15 phút. */
export function createPairingCode(memberId: string): Promise<PairingCode> {
  return request<PairingCode>('/pairing-codes', { method: 'POST', body: { member_id: memberId } });
}

export function setPushToken(pushToken: string | null): Promise<void> {
  return request<void>('/devices/me/push-token', { method: 'PUT', body: { push_token: pushToken } });
}

/** Bản dữ liệu của gia đình dạng trang HTML (chỉ người con). Gia đình dùng lâu thì trang dài, nên chờ lâu hơn. */
export function fetchFamilyExport(): Promise<string> {
  return request<string>('/family/export', { as: 'text', timeoutMs: 60_000 });
}

/** Đăng xuất máy này khỏi gia đình. */
export function signOutDevice(): Promise<void> {
  return request<void>('/devices/me', { method: 'DELETE' });
}

/** Đường dẫn t.me để liên kết Telegram của người con đang dùng máy. */
export function linkTelegram(): Promise<{ url: string; expires_at: string }> {
  return request<{ url: string; expires_at: string }>('/telegram/link', { method: 'POST' });
}

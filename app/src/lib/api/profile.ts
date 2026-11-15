import { request } from '@/lib/api/client';
import type { Profile, ProfileInput } from '@/types/api';

/** Hồ sơ của một người trong gia đình (thường là bố mẹ). */
export function getProfile(memberId: string): Promise<Profile> {
  return request<Profile>(`/members/${encodeURIComponent(memberId)}/profile`);
}

export function updateProfile(memberId: string, input: ProfileInput): Promise<Profile> {
  return request<Profile>(`/members/${encodeURIComponent(memberId)}/profile`, { method: 'PUT', body: input });
}

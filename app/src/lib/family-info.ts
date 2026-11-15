import { getProfile, listAppointments, listContacts } from '@/lib/api';
import { cachedStore } from '@/lib/cached-store';
import { StorageKeys } from '@/lib/storage-keys';
import type { Appointment, Contact, Profile } from '@/types/api';

/**
 * Thông tin gia đình người con nhập (danh bạ tin cậy, lịch hẹn, hồ sơ bố mẹ). Máy bố mẹ giữ bản sao
 * trong AsyncStorage (thông tin của chính bố mẹ trên máy của bố mẹ; SecureStore quá nhỏ cho dữ liệu này)
 * để thẻ Thông tin và lịch hẹn mở được cả khi mất mạng.
 */
export const contactStore = cachedStore<Contact[]>(StorageKeys.contacts);
export const appointmentStore = cachedStore<Appointment[]>(StorageKeys.appointments);
/** Hồ sơ theo id thành viên. */
export const profileStore = cachedStore<Record<string, Profile>>(StorageKeys.profiles);

// Lịch hẹn máy bố mẹ tải về và đặt lời nhắc: 60 ngày tới (máy chủ kèm cả hôm qua).
const APPOINTMENT_DAYS = 60;

export async function syncContacts(): Promise<Contact[]> {
  const contacts = await listContacts();
  contactStore.set(contacts);
  return contacts;
}

/** `days`: máy con xem xa hơn (cả năm) để quản lý lịch. */
export async function syncAppointments(days = APPOINTMENT_DAYS): Promise<Appointment[]> {
  const appointments = await listAppointments(days);
  appointmentStore.set(appointments);
  return appointments;
}

export async function syncProfile(memberId: string): Promise<Profile> {
  const profile = await getProfile(memberId);
  profileStore.set({ ...(profileStore.get() ?? {}), [memberId]: profile });
  return profile;
}

export function loadFamilyInfo(): void {
  contactStore.load();
  appointmentStore.load();
  profileStore.load();
}

export function clearFamilyInfo(): void {
  contactStore.clear();
  appointmentStore.clear();
  profileStore.clear();
}

/** Hồ sơ còn trống hết (con chưa điền gì). */
export function isEmptyProfile(profile: Profile | undefined): boolean {
  if (!profile) return true;
  const { updated_at: _updated, birth_year, ...texts } = profile;
  return birth_year === null && Object.values(texts).every((value) => !value.trim());
}

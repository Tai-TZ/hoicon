import { request } from '@/lib/api/client';
import type { Contact, ContactInput } from '@/types/api';

/** Danh bạ tin cậy của gia đình, theo thứ tự con đã xếp. */
export async function listContacts(): Promise<Contact[]> {
  const data = await request<{ contacts: Contact[] }>('/contacts');
  return data.contacts;
}

/** Máy chủ chuẩn hoá số điện thoại; 422 nếu không phải số Việt Nam. */
export function createContact(input: ContactInput): Promise<Contact> {
  return request<Contact>('/contacts', { method: 'POST', body: input });
}

export function updateContact(id: string, input: ContactInput): Promise<Contact> {
  return request<Contact>(`/contacts/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
}

export function deleteContact(id: string): Promise<void> {
  return request<void>(`/contacts/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

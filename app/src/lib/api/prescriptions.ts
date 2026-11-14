import { request } from '@/lib/api/client';
import type { ConfirmResult, Medication, Prescription, PrescriptionInput } from '@/types/api';

/** Mặc định máy chủ trả đơn đang chờ xác nhận và đơn đang dùng. */
export async function listPrescriptions(status?: Prescription['status']): Promise<Prescription[]> {
  const data = await request<{ prescriptions: Prescription[] }>('/prescriptions', { query: { status } });
  return data.prescriptions;
}

export function createPrescription(input: PrescriptionInput): Promise<Prescription> {
  return request<Prescription>('/prescriptions', { method: 'POST', body: input });
}

export function updatePrescription(id: string, input: PrescriptionInput): Promise<Prescription> {
  return request<Prescription>(`/prescriptions/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
}

/** Ngừng dùng đơn (máy chủ chuyển sang lưu trữ). */
export function archivePrescription(id: string): Promise<void> {
  return request<void>(`/prescriptions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function confirmPrescription(id: string, answers: Record<string, 'Đúng' | 'Không phải'>): Promise<ConfirmResult> {
  return request<ConfirmResult>(`/prescriptions/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    body: { answers },
    timeoutMs: 30_000,
  });
}

/** Thuốc đang dùng đã xác nhận: máy bố mẹ dùng để đặt lời nhắc hằng ngày. */
export async function listMedications(): Promise<Medication[]> {
  const data = await request<{ items: Medication[] }>('/medications');
  return data.items;
}

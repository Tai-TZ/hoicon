import { request } from '@/lib/api/client';
import type { ConfirmResult, DosesToday, Medication, Prescription, PrescriptionInput } from '@/types/api';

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

/** `memberId`: người uống, khi bố mẹ chụp hộ đơn của người kia. */
export function confirmPrescription(
  id: string,
  answers: Record<string, 'Đúng' | 'Không phải'>,
  memberId?: string,
): Promise<ConfirmResult> {
  return request<ConfirmResult>(`/prescriptions/${encodeURIComponent(id)}/confirm`, {
    method: 'POST',
    body: { answers, member_id: memberId },
    timeoutMs: 30_000,
  });
}

/** Thuốc đang dùng đã xác nhận: máy bố mẹ dùng để đặt lời nhắc hằng ngày. */
export async function listMedications(): Promise<Medication[]> {
  const data = await request<{ items: Medication[] }>('/medications');
  return data.items;
}

/** Bố mẹ bấm "Đã uống" cho một giờ uống (giờ Việt Nam). `day` mặc định hôm nay; được ghi cho hôm qua. */
export function takeDose(time: string, day?: string): Promise<void> {
  return request<void>('/doses', { method: 'POST', body: day ? { time, day } : { time } });
}

/** Các giờ uống hôm nay và trạng thái từng giờ. */
export function dosesToday(): Promise<DosesToday> {
  return request<DosesToday>('/doses/today');
}

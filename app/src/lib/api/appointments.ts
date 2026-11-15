import { request } from '@/lib/api/client';
import type { Appointment, AppointmentInput } from '@/types/api';

/** Lịch hẹn sắp tới trong `days` ngày (kèm cả hôm qua), xếp theo giờ hẹn. */
export async function listAppointments(days = 60): Promise<Appointment[]> {
  const data = await request<{ appointments: Appointment[] }>('/appointments', { query: { days } });
  return data.appointments;
}

export function createAppointment(input: AppointmentInput): Promise<Appointment> {
  return request<Appointment>('/appointments', { method: 'POST', body: input });
}

export function updateAppointment(id: string, input: AppointmentInput): Promise<Appointment> {
  return request<Appointment>(`/appointments/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
}

export function deleteAppointment(id: string): Promise<void> {
  return request<void>(`/appointments/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

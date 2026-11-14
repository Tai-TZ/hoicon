import type { EventKind, IndicatorKind, Role } from '@/types/api';

export const KIND_LABEL: Record<EventKind, string> = {
  scam: 'Lừa đảo',
  prescription: 'Đơn thuốc',
  document: 'Giấy tờ',
  emergency: 'Khẩn cấp',
  other: 'Câu hỏi',
};

export const ROLE_LABEL: Record<Role, string> = {
  parent: 'Bố mẹ',
  child: 'Con cháu',
};

export const INDICATOR_LABEL: Record<IndicatorKind, string> = {
  phone: 'số điện thoại',
  url: 'đường link',
  bank_account: 'số tài khoản',
};

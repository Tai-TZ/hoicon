import type { Titles } from '@/lib/honorific';
import type { Contact } from '@/types/api';

/** Một người bố mẹ có thể bấm gọi. */
export interface Callee {
  key: string;
  /** Cách gọi trên nút: "con", "con Hà", "bác sĩ Hùng". */
  name: string;
  /** Quan hệ, ví dụ "Bác sĩ", "Hàng xóm". */
  relation: string;
  phone: string;
  emergency: boolean;
}

function childCallees(t: Titles): Callee[] {
  const withPhone = t.children.filter((c) => c.phone);
  return withPhone.map((c) => ({
    key: `member-${c.id}`,
    name: withPhone.length > 1 ? `${t.child} ${c.display_name}` : t.child,
    relation: '',
    phone: c.phone ?? '',
    emergency: true,
  }));
}

function contactCallee(c: Contact): Callee {
  return { key: `contact-${c.id}`, name: c.name, relation: c.relation, phone: c.phone, emergency: c.emergency };
}

/** Nút gọi nhanh trên màn hình chính: các con có số, rồi người con đã chọn "hiện trên màn hình của bố mẹ". */
export function quickCallees(t: Titles, contacts: readonly Contact[] | null): Callee[] {
  return [...childCallees(t), ...(contacts ?? []).filter((c) => c.show_on_parent_home).map(contactCallee)];
}

/** Danh sách gọi đầy đủ: các con, rồi danh bạ tin cậy theo thứ tự con đã xếp. */
export function allCallees(t: Titles, contacts: readonly Contact[] | null): Callee[] {
  return [...childCallees(t), ...(contacts ?? []).map(contactCallee)];
}

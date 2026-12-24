import type { ChildTitle, Family, Member, ParentTitle } from '@/types/api';

/**
 * Cách xưng hô trong gia đình. Mọi chữ hiện ra và câu đọc to đều lấy từ đây,
 * không viết cứng "mẹ" hay "con".
 */
export interface Titles {
  /** "mẹ", "bố", "ông", "bà" */
  parent: ParentTitle;
  /** "Mẹ" — đầu câu */
  Parent: string;
  /** "con", "cháu" */
  child: ChildTitle;
  /** "Con" — đầu câu */
  Child: string;
  /** Tên người con đầu tiên trong gia đình (người tạo gia đình). */
  childName: string | null;
  /** Tên bố mẹ, ví dụ "Lan"; trùng cách gọi khi chưa nhập tên. */
  parentName: string | null;
  /** Số để bố mẹ bấm "Gọi con". */
  childPhone: string | null;
  /** Số để con bấm "Gọi mẹ". */
  parentPhone: string | null;
  children: Member[];
  parents: Member[];
}

export const PARENT_TITLES: readonly ParentTitle[] = ['mẹ', 'bố', 'ông', 'bà'];
export const CHILD_TITLES: readonly ChildTitle[] = ['con', 'cháu'];

export function capitalize(word: string): string {
  return word ? word.charAt(0).toLocaleUpperCase('vi') + word.slice(1) : word;
}

const byJoined = (a: Member, b: Member) => a.created_at.localeCompare(b.created_at);

export function titlesOf(family: Family | null, members: readonly Member[]): Titles {
  const parent = family?.parent_title ?? 'mẹ';
  const child = family?.child_title ?? 'con';
  const children = members.filter((m) => m.role === 'child').sort(byJoined);
  const parents = members.filter((m) => m.role === 'parent').sort(byJoined);
  return {
    parent,
    Parent: capitalize(parent),
    child,
    Child: capitalize(child),
    childName: children[0]?.display_name ?? null,
    parentName: parents[0]?.display_name ?? null,
    childPhone: children.find((m) => m.phone)?.phone ?? null,
    parentPhone: parents.find((m) => m.phone)?.phone ?? null,
    children,
    parents,
  };
}

/** Tên đã là cách gọi sẵn: "Bố", "Ông Tư". Nhà có cả bố và mẹ thì người thứ hai hay được ghi tên như vậy. */
function hasOwnTitle(name: string): boolean {
  const first = name.split(/\s+/)[0].toLocaleLowerCase('vi');
  return (PARENT_TITLES as readonly string[]).includes(first);
}

/** Cách gọi một người bố mẹ, viết thường: "mẹ Lan" khi đã có tên riêng, "mẹ" hay "bố" khi tên chỉ là cách gọi. */
function labelOfParent(name: string | null, t: Pick<Titles, 'parent'>): string {
  const trimmed = name?.trim();
  if (!trimmed) return t.parent;
  return hasOwnTitle(trimmed) ? trimmed.charAt(0).toLocaleLowerCase('vi') + trimmed.slice(1) : `${t.parent} ${trimmed}`;
}

/** "mẹ Lan" khi đã có tên riêng, "mẹ" khi tên chỉ là cách gọi. */
export function parentLabel(t: Pick<Titles, 'parent' | 'parentName'>): string {
  return labelOfParent(t.parentName, t);
}

/**
 * Gọi lại cho đúng người đã hỏi: nhà có cả bố và mẹ thì bố hỏi phải gọi bố. Người đó chưa có số (hoặc không rõ ai hỏi)
 * thì gọi người bố mẹ đầu tiên có số, và nhãn nút nói rõ là ai.
 */
export function callbackTo(askedBy: string | null, t: Pick<Titles, 'parent' | 'parents'>): { label: string; phone: string } | null {
  const withPhone = t.parents.filter((p) => p.phone);
  const who = withPhone.find((p) => p.display_name === askedBy?.trim()) ?? withPhone[0];
  if (!who?.phone) return null;
  return { label: t.parents.length > 1 ? labelOfParent(who.display_name, t) : t.parent, phone: who.phone };
}

/** Ai đã hỏi, để hiện trên máy con: "Mẹ", "Mẹ Lan", hoặc tên người con khác (khi con tự thử). */
export function askerLabel(askedBy: string | null, t: Pick<Titles, 'parent' | 'Parent' | 'parents'>): string {
  const name = askedBy?.trim();
  if (!name || name.toLocaleLowerCase('vi') === t.parent) return t.Parent;
  return t.parents.some((p) => p.display_name === name) ? capitalize(labelOfParent(name, t)) : name;
}

/** Tên người con khi gia đình có nhiều con, để bố mẹ biết ai trả lời: "Con Minh". */
export function childLabel(t: Pick<Titles, 'Child' | 'children'>, name: string | null): string {
  return t.children.length > 1 && name ? `${t.Child} ${name}` : t.Child;
}

import type { ChildTitle, Family, Member, ParentTitle } from '@/types/api';

/** Một người bố mẹ, cách gọi đã tính sẵn (riêng của người đó, không có thì theo cách gọi chung). */
export type Parent = Member & { title: ParentTitle };

/**
 * Cách xưng hô trong gia đình. Mọi chữ hiện ra và câu đọc to đều lấy từ đây,
 * không viết cứng "mẹ" hay "con".
 */
export interface Titles {
  /**
   * Trên máy bố mẹ: cách gọi đúng người dùng máy. Trên máy con: "mẹ", hoặc "bố mẹ" khi nhà có cả hai; nói về một
   * người thì dùng `titlesAbout`.
   */
  parent: string;
  /** "Mẹ" — đầu câu */
  Parent: string;
  /** "con", "cháu" */
  child: ChildTitle;
  /** "Con" — đầu câu */
  Child: string;
  /** Tên người con đầu tiên trong gia đình (người tạo gia đình). */
  childName: string | null;
  /** Số để bố mẹ bấm "Gọi con". */
  childPhone: string | null;
  /** Số để con bấm "Gọi mẹ". */
  parentPhone: string | null;
  children: Member[];
  parents: Parent[];
}

export const PARENT_TITLES: readonly ParentTitle[] = ['mẹ', 'bố', 'ông', 'bà'];
export const CHILD_TITLES: readonly ChildTitle[] = ['con', 'cháu'];
const PARTNER: Record<ParentTitle, ParentTitle> = { mẹ: 'bố', bố: 'mẹ', ông: 'bà', bà: 'ông' };

export function capitalize(word: string): string {
  return word ? word.charAt(0).toLocaleUpperCase('vi') + word.slice(1) : word;
}

const byJoined = (a: Member, b: Member) => a.created_at.localeCompare(b.created_at);

/** Gọi chung: "bố mẹ", "ông bà"; mọi người cùng cách gọi thì giữ nguyên (giống `together` ở máy chủ). */
function together(titles: readonly ParentTitle[]): string {
  const distinct = [...new Set(titles)];
  if (distinct.length === 2 && PARTNER[distinct[0]] === distinct[1]) return distinct.includes('mẹ') ? 'bố mẹ' : 'ông bà';
  return distinct.join(' và ');
}

/** `self`: người đang dùng máy. Là bố mẹ thì mọi câu trên máy đó gọi đúng người đó. */
export function titlesOf(family: Family | null, members: readonly Member[], self: Member | null = null): Titles {
  const common = family?.parent_title ?? 'mẹ';
  const child = family?.child_title ?? 'con';
  const children = members.filter((m) => m.role === 'child').sort(byJoined);
  const parents = members
    .filter((m) => m.role === 'parent')
    .sort(byJoined)
    .map((m) => ({ ...m, title: m.title ?? common }));
  const parent = self?.role === 'parent' ? (self.title ?? common) : together(parents.map((p) => p.title)) || common;
  return {
    parent,
    Parent: capitalize(parent),
    child,
    Child: capitalize(child),
    childName: children[0]?.display_name ?? null,
    childPhone: children.find((m) => m.phone)?.phone ?? null,
    parentPhone: parents.find((m) => m.phone)?.phone ?? null,
    children,
    parents,
  };
}

function findParent(t: Pick<Titles, 'parents'>, who: string | null | undefined): Parent | undefined {
  const key = who?.trim();
  return key ? t.parents.find((p) => p.id === key || p.display_name === key) : undefined;
}

/** Cách xưng hô khi nói về một người bố mẹ (mã hoặc tên). Không tìm thấy (con tự thử) thì giữ cách gọi chung. */
export function titlesAbout(t: Titles, who: string | null | undefined): Titles {
  const parent = findParent(t, who);
  return parent ? { ...t, parent: parent.title, Parent: capitalize(parent.title) } : t;
}

/** Cách gọi nằm sẵn trong tên: "Bố", "Ông Tư". */
function titleInName(name: string): ParentTitle | undefined {
  const first = name.trim().toLocaleLowerCase('vi').split(/\s+/)[0];
  return PARENT_TITLES.find((title) => title === first);
}

/** Cách gọi điền sẵn khi thêm người bố mẹ: theo tên vừa nhập, chưa rõ thì nhà đã có mẹ, người mới thường là bố. */
export function suggestTitle(name: string, t: Pick<Titles, 'parents'>): ParentTitle {
  const first = t.parents[0]?.title;
  return titleInName(name) ?? (first ? PARTNER[first] : 'mẹ');
}

/** Cách gọi một người, viết thường: "mẹ Lan" khi có tên riêng; tên đã là cách gọi ("Bố", "Ông Tư") thì giữ nguyên. */
function labelOfParent(parent: Parent): string {
  const name = parent.display_name.trim();
  if (!titleInName(name)) return `${parent.title} ${name}`;
  return name.includes(' ') ? name.charAt(0).toLocaleLowerCase('vi') + name.slice(1) : parent.title;
}

/** Nói về một người trong câu: nhà một người thì "mẹ", nhà nhiều người thì kèm tên cho rõ: "bố Tâm". */
export function whichParent(t: Pick<Titles, 'parent' | 'parents'>, who: string | null | undefined): string {
  if (t.parents.length < 2) return t.parents[0]?.title ?? t.parent;
  const parent = findParent(t, who);
  // Chưa rõ là ai thì gọi chung, không lấy đại người đầu tiên.
  return parent ? labelOfParent(parent) : t.parent;
}

/** Dòng phụ ở đầu thẻ Cảnh báo: "mẹ Lan". Không có gì thêm ngoài cách gọi, hoặc nhà có nhiều người, thì null. */
export function parentLabel(t: Pick<Titles, 'parents'>): string | null {
  if (t.parents.length !== 1) return null;
  const label = labelOfParent(t.parents[0]);
  return label === t.parents[0].title ? null : label;
}

/**
 * Gọi lại cho đúng người đã hỏi: nhà có cả bố và mẹ thì bố hỏi phải gọi bố. Người đó chưa có số (hoặc không rõ ai hỏi)
 * thì gọi người bố mẹ đầu tiên có số, và nhãn nút nói rõ là ai.
 */
export function callbackTo(askedBy: string | null, t: Pick<Titles, 'parents'>): { label: string; phone: string } | null {
  const asker = findParent(t, askedBy);
  const who = asker?.phone ? asker : t.parents.find((p) => p.phone);
  if (!who?.phone) return null;
  return { label: t.parents.length > 1 ? labelOfParent(who) : who.title, phone: who.phone };
}

/** Ai đã hỏi, để hiện trên máy con: "Mẹ", "Mẹ Lan", hoặc tên người con khác (khi con tự thử). */
export function askerLabel(askedBy: string | null, t: Pick<Titles, 'Parent' | 'parents'>): string {
  const parent = findParent(t, askedBy);
  return parent ? capitalize(labelOfParent(parent)) : askedBy?.trim() || t.Parent;
}

/** Tên người con khi gia đình có nhiều con, để bố mẹ biết ai trả lời: "Con Minh". */
export function childLabel(t: Pick<Titles, 'Child' | 'children'>, name: string | null): string {
  return t.children.length > 1 && name ? `${t.Child} ${name}` : t.Child;
}

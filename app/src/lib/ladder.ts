import { clock } from '@/lib/format';
import { childLabel, type Titles } from '@/lib/honorific';
import type { AskEvent } from '@/types/api';

/** done: đã xong; now: đang chờ bước này; next: bước sau; warn: bố mẹ nên tự làm gì đó. */
export type StepState = 'done' | 'now' | 'next' | 'warn';

export interface LadderStep {
  key: string;
  text: string;
  state: StepState;
  /** Bước "gọi 115" có nút gọi ngay. */
  call115?: boolean;
}

type T = Pick<Titles, 'child' | 'Child' | 'children' | 'Parent'>;

/**
 * Thang chuyển tiếp cho máy bố mẹ: Hỏi Con chuyển cho con → báo tới máy từng con (hoặc chờ hết giờ nghỉ) →
 * nhắc lại nếu Đỏ mà chưa ai xem → con xem → con trả lời. Không báo được, hoặc nhắc rồi vẫn chưa ai xem,
 * thì bảo bố mẹ gọi con; chuyện cấp cứu thì luôn có bước gọi 115. Rỗng khi không có thông tin thang.
 */
export function ladderSteps(event: AskEvent, t: T): LadderStep[] {
  const p = event.progress;
  if (!p || p.children.length === 0) return [];
  const who = (name: string) => (t.children.length > 1 ? `${t.child} ${name}` : t.child);
  const steps: LadderStep[] = [
    {
      key: 'forward',
      text:
        event.risk === 'red'
          ? `Chuyện này cần ${t.child} biết ngay, Hỏi Con đã chuyển cho ${t.child}`
          : `Hỏi Con chưa chắc nên đã chuyển cho ${t.child}`,
      state: 'done',
    },
  ];
  for (const c of p.children) {
    const at = c.at ? clock(c.at) : '';
    if (c.status === 'sent') steps.push({ key: `c-${c.name}`, text: `Đã báo tới máy ${who(c.name)}${at ? ` lúc ${at}` : ''}`, state: 'done' });
    else if (c.status === 'quiet')
      steps.push({ key: `c-${c.name}`, text: `${childLabel(t, c.name)} đang trong giờ nghỉ. Hỏi Con sẽ báo lúc ${at}`, state: 'now' });
    else if (c.status === 'failed') steps.push({ key: `c-${c.name}`, text: `Chưa báo được tới máy ${who(c.name)}`, state: 'warn' });
    else if (c.status === 'waiting')
      // Phân công: chưa ai xem thì Hỏi Con chuyển cho người tiếp theo.
      steps.push({ key: `c-${c.name}`, text: at ? `Chưa ai xem thì ${at} Hỏi Con chuyển cho ${who(c.name)}` : `Sau đó tới ${who(c.name)}`, state: 'next' });
    else steps.push({ key: `c-${c.name}`, text: `Đang báo cho ${who(c.name)}…`, state: 'now' });
  }
  const reached = p.children.some((c) => c.status === 'sent');
  const seen = !!event.seen_at;
  const replied = !!p.replied_at;
  if (!seen && p.reminded_at) {
    steps.push({ key: 'remind', text: `Chưa ai xem nên Hỏi Con đã nhắc lại lúc ${clock(p.reminded_at)}`, state: 'done' });
  } else if (!seen && p.remind_at) {
    steps.push({ key: 'remind', text: `Chưa ai xem thì ${clock(p.remind_at)} Hỏi Con nhắc lại`, state: 'next' });
  }
  if (seen) {
    const at = event.seen_at ? ` lúc ${clock(event.seen_at)}` : '';
    steps.push({ key: 'seen', text: `${childLabel(t, event.seen_by)} đã xem${at}`, state: 'done' });
  } else {
    steps.push({ key: 'seen', text: `Chờ ${t.child} mở xem`, state: reached ? 'now' : 'next' });
  }
  if (p.claimed_by) {
    steps.push({ key: 'claim', text: `${childLabel(t, p.claimed_by)} đã nhận việc này`, state: 'done' });
  }
  if (replied) {
    steps.push({ key: 'reply', text: `${childLabel(t, p.replied_by)} đã trả lời. ${t.Parent} xem lời nhắn nhé`, state: 'done' });
  } else {
    steps.push({ key: 'reply', text: `Chờ ${t.child} trả lời`, state: seen ? 'now' : 'next' });
  }
  const nobodyReached = p.children.every((c) => c.status === 'failed');
  if (!replied && (nobodyReached || (!seen && !!p.reminded_at))) {
    steps.push({ key: 'call', text: `${t.Parent} gọi điện cho ${t.child} nhé`, state: 'warn' });
  }
  if (!replied && event.kind === 'emergency') {
    steps.push({ key: '115', text: `Thấy nặng thì gọi 115 ngay, không cần chờ ${t.child}`, state: 'warn', call115: true });
  }
  return steps;
}

/** Mọi người con đều đang trong giờ nghỉ: lúc sớm nhất Hỏi Con sẽ báo. */
export function quietUntil(event: AskEvent): string | null {
  const children = event.progress?.children ?? [];
  if (children.length === 0 || children.some((c) => c.status !== 'quiet' || !c.at)) return null;
  return children.map((c) => c.at as string).sort()[0];
}

/** Kiểu dữ liệu theo hợp đồng API v1 của backend (bản nguồn: tài liệu hợp đồng API). */

export type Role = 'parent' | 'child';
export type ParentTitle = 'mẹ' | 'bố' | 'ông' | 'bà';
export type ChildTitle = 'con' | 'cháu';
export type Risk = 'red' | 'yellow' | 'green';
export type EventKind = 'scam' | 'prescription' | 'document' | 'other' | 'emergency';
export type AlertStatus = 'none' | 'pending' | 'delivered' | 'seen' | 'failed';
export type Platform = 'ios' | 'android' | 'web';

export interface Family {
  id: string;
  parent_title: ParentTitle;
  child_title: ChildTitle;
  created_at: string;
}

export interface Member {
  id: string;
  role: Role;
  display_name: string;
  phone: string | null;
  telegram_linked: boolean;
  has_device: boolean;
  created_at: string;
}

export interface Session {
  token: string;
  member: Member;
  family: Family;
}

export interface Me {
  member: Member;
  family: Family;
  members: Member[];
}

export interface PrescriptionItem {
  id: string;
  drug: string;
  dose: string;
  times: string[];
  note: string;
  needs_review: boolean;
}

export interface PrescriptionQuestion {
  id: string;
  text: string;
  options: string[];
  item_index: number;
}

export interface Prescription {
  id: string;
  event_id: string | null;
  title: string;
  status: 'pending' | 'confirmed' | 'archived';
  source: 'ai' | 'manual';
  items: PrescriptionItem[];
  questions: PrescriptionQuestion[];
  created_at: string;
  confirmed_at: string | null;
}

export interface AskEvent {
  id: string;
  kind: EventKind;
  risk: Risk;
  confidence: number;
  title: string;
  answer: string;
  actions: string[];
  /** Tên các dấu hiệu lừa đảo tìm thấy, ví dụ "Đòi chuyển tiền". */
  signals: string[];
  /** Một câu tóm tắt cho người con. */
  alert_summary: string;
  /** Người con nên xem lại (ảnh không đọc được, câu hỏi chưa hiểu). */
  needs_review: boolean;
  alert_status: AlertStatus;
  seen_at: string | null;
  /** Tên người con đã xem. */
  seen_by: string | null;
  asked_by: string | null;
  analyzer: 'rules' | 'llm';
  thread_id: string;
  created_at: string;
  question_text: string | null;
  /** Đường dẫn tương đối; phải gửi kèm khoá đăng nhập khi tải. */
  image_url: string | null;
  prescription: Prescription | null;
  feedback: 'correct' | 'wrong' | null;
  /** Đã chia sẻ lên kho lừa đảo của cộng đồng. */
  reported: boolean;
}

export interface Reply {
  id: number;
  event_id: string | null;
  text: string;
  from_name: string;
  at: string;
}

export interface ScheduleItem {
  drug: string;
  dose: string;
  times: string[];
}

export interface Medication {
  drug: string;
  dose: string;
  times: string[];
  note: string;
  prescription_id: string;
  prescription_title: string;
}

export type IndicatorKind = 'phone' | 'url' | 'bank_account';

export interface Indicator {
  kind: IndicatorKind;
  value: string;
  reports: number;
}

export interface ScamCheck {
  kind: IndicatorKind | 'unknown';
  value: string;
  reports: number;
  last_reported_at: string | null;
  known: boolean;
}

export interface ScamSign {
  key: string;
  label: string;
  description: string;
}

export interface ScamScenario {
  key: string;
  title: string;
  description: string;
  advice: string;
  examples: string[];
}

export interface ScamPatterns {
  signs: ScamSign[];
  scenarios: ScamScenario[];
}

export interface PairingCode {
  code: string;
  member_id: string;
  expires_at: string;
}

export interface PrescriptionInput {
  title: string;
  event_id?: string | null;
  items: { drug: string; dose?: string; times: string[]; note?: string }[];
}

export interface ConfirmResult {
  prescription: Prescription;
  schedule: ScheduleItem[];
  needs_child: string[];
}

export interface ReportResult {
  report_id: string;
  indicators: Indicator[];
}

/** `data` của thông báo đẩy từ máy chủ, và của lời nhắc uống thuốc tạo trên máy. */
export type PushData =
  | { type: 'alert'; event_id: string }
  | { type: 'escalation'; event_id: string }
  | { type: 'reply'; reply_id: number; event_id: string | null }
  | { type: 'medication'; time: string }
  | { type: 'device'; member_id: string };

/** Kiểu dữ liệu theo hợp đồng API v1 của backend (bản nguồn: tài liệu hợp đồng API). */

export type Role = 'parent' | 'child';
export type ParentTitle = 'mẹ' | 'bố' | 'ông' | 'bà';
export type ChildTitle = 'con' | 'cháu';
export type Risk = 'red' | 'yellow' | 'green';
export type EventKind = 'scam' | 'prescription' | 'document' | 'other' | 'emergency';
export type AlertStatus = 'none' | 'pending' | 'delivered' | 'seen' | 'failed';
export type Platform = 'ios' | 'android' | 'web';
export type VoiceStatus = 'none' | 'pending' | 'processing' | 'ready' | 'failed';
/** Giọng đọc câu trả lời trên máy bố mẹ: của máy, tự nhiên (máy chủ tạo), hoặc giọng con do máy tạo. */
export type VoiceMode = 'device' | 'natural' | 'child';

/** Cài đặt chung của gia đình; người con đổi từ xa, máy bố mẹ đọc qua `/me`. */
export interface FamilySettings {
  voice: VoiceMode;
  /** Giọng của người con nào (khi `voice` là 'child'); người đó phải có giọng đã sẵn sàng. */
  child_voice_member_id: string | null;
  /** false: giọng con chỉ đọc chữ con tự viết (lời nhắn, lời dặn). true: đọc cả câu trả lời thường. */
  child_voice_for_answers: boolean;
  /** Tốc độ giọng của máy, 0.7–1.3. */
  speech_rate: number;
  /** Cỡ chữ trên máy bố mẹ: 1.0, 1.15 hoặc 1.3. */
  text_scale: number;
  /** Câu Hỏi Con chưa trả lời được thì chuyển cho con. */
  forward_unanswered: boolean;
  /** Giọng tự nhiên có sẵn (id từ `/voices`); null: giọng mặc định của máy chủ. */
  natural_voice: string | null;
  /** Lời nhắn, lời dặn của mỗi người con đọc bằng giọng của chính người đó (khi giọng đã sẵn sàng). */
  own_voice_for_replies: boolean;
  /** Hỏi thăm mỗi sáng: máy bố mẹ hỏi lúc `checkin_time`; tới `checkin_deadline` chưa trả lời thì báo con (giờ Việt Nam). */
  checkin_enabled: boolean;
  checkin_time: string;
  checkin_deadline: string;
  /** Xác nhận uống thuốc: quá giờ uống `dose_grace_minutes` phút chưa bấm "Đã uống" thì ghi bỏ lỡ; hai lần liền thì báo con. */
  dose_check_enabled: boolean;
  dose_grace_minutes: number;
  /** Phân công: việc không khẩn báo người trực trước, quá `handoff_minutes` chưa ai xem thì chuyển người tiếp theo. Đỏ luôn báo mọi người. */
  duty_enabled: boolean;
  /** Thứ tự các con (mã thành viên); người chưa có xếp cuối. */
  duty_order: string[];
  /** Đổi người trực mỗi tuần (thứ Hai), xoay vòng theo `duty_order`. */
  duty_rotate_weekly: boolean;
  handoff_minutes: number;
}

/** Cài đặt riêng của từng người: giờ yên lặng (giờ Việt Nam, cả hai cùng có hoặc cùng null). */
export interface MemberSettings {
  quiet_start: string | null;
  quiet_end: string | null;
  /** Bản tin buổi tối cho người con (giờ Việt Nam). */
  digest_enabled: boolean;
  digest_time: string;
}

export interface Family {
  id: string;
  parent_title: ParentTitle;
  child_title: ChildTitle;
  settings: FamilySettings;
  /** Đổi giọng đọc người con đề xuất, chờ bố mẹ nghe thử và đồng ý. */
  voice_proposal?: VoiceProposal | null;
  created_at: string;
}

/** Giọng đọc mới chờ bố mẹ đồng ý: đổi cài đặt giọng, hoặc một bản thu giọng bố mẹ chưa nghe. */
export interface VoiceProposal {
  changes: Partial<FamilySettings>;
  /** Một đoạn ngắn đọc to cho bố mẹ: giọng mới là giọng gì, đọc những gì. */
  summary: string;
  proposed_by: string;
  proposed_by_name: string;
  created_at: string;
}

export interface Member {
  id: string;
  role: Role;
  display_name: string;
  /** Cách gọi riêng của bố mẹ này; trống thì theo cách gọi chung (`family.parent_title`). */
  title?: ParentTitle | null;
  phone: string | null;
  telegram_linked: boolean;
  has_device: boolean;
  settings: MemberSettings;
  voice_status: VoiceStatus;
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
  /** Bố hay mẹ uống đơn này; null: chưa rõ, người con cần chọn. */
  member_id: string | null;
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
  /** 'note': từ lời con dặn (`note_id`). 'family': từ danh bạ, hồ sơ, lịch hẹn con đã nhập. */
  analyzer: 'rules' | 'llm' | 'note' | 'family';
  note_id: string | null;
  /** Câu trả lời nói về một người trong danh bạ: hiện nút "Gọi {name}" thật to. */
  call: { name: string; phone: string } | null;
  thread_id: string;
  created_at: string;
  question_text: string | null;
  /** Chữ máy bố mẹ tự đọc được trong ảnh (có thể sai chữ, mất dấu). */
  image_text?: string | null;
  /** Đường dẫn tương đối; phải gửi kèm khoá đăng nhập khi tải. */
  image_url: string | null;
  prescription: Prescription | null;
  feedback: 'correct' | 'wrong' | null;
  /** Bố mẹ (hoặc con) trả lời "Câu trả lời có giúp không?"; null khi chưa trả lời. */
  helpful: boolean | null;
  /** Đã chia sẻ lên kho lừa đảo của cộng đồng. */
  reported: boolean;
  /** Thang chuyển tiếp (đang chờ ai). Chỉ có khi lấy một câu; null khi Hỏi Con đã tự trả lời. */
  progress?: EventProgress | null;
  /** Có người trong nhà đã báo câu trả lời này sai hoặc không phù hợp. */
  content_reported: boolean;
  /** "Tôi nhận việc này": tên, mã và lúc người con nhận việc. */
  claimed_by?: string | null;
  claimed_by_id?: string | null;
  claimed_at?: string | null;
}

/** Lý do báo một câu trả lời: sai, có thể gây hại, khó chịu hoặc không phù hợp, khác. */
export type ContentReportReason = 'wrong' | 'harmful' | 'offensive' | 'other';

/** Từng người con: đang gửi, đang nghỉ (giờ yên tĩnh, `at` là lúc sẽ báo), đã tới máy (`at` là lúc gửi), không gửi được. */
export interface ChildStep {
  name: string;
  /** waiting: gia đình phân công, chưa tới lượt người này (`at`: lúc sẽ tới lượt nếu người trước chưa xem). */
  status: 'sending' | 'quiet' | 'sent' | 'failed' | 'waiting';
  at: string | null;
}

export interface EventProgress {
  children: ChildStep[];
  /** Đỏ chưa ai xem: lúc Hỏi Con sẽ nhắc lại các con. */
  remind_at: string | null;
  reminded_at: string | null;
  replied_by: string | null;
  replied_at: string | null;
  /** "Tôi nhận việc này": tên người con đã nhận. */
  claimed_by?: string | null;
  claimed_at?: string | null;
}

export interface Reply {
  id: number;
  event_id: string | null;
  /** Có thể rỗng khi con chỉ gửi lời nhắn thoại. */
  text: string;
  from_name: string;
  at: string;
  has_audio: boolean;
  /** Đường dẫn tương đối; tải kèm khoá đăng nhập. */
  audio_url: string | null;
  note_id: string | null;
}

/** Lời con dặn: câu trả lời con viết sẵn (có thể kèm giọng thật) để Hỏi Con trả lời bố mẹ. */
export interface Note {
  id: string;
  question: string;
  answer: string;
  has_audio: boolean;
  /** Đường dẫn tương đối; tải kèm khoá đăng nhập. */
  audio_url: string | null;
  source_event_id: string | null;
  created_by: string | null;
  use_count: number;
  created_at: string;
  updated_at: string;
}

export interface NoteInput {
  question: string;
  answer: string;
  audio_base64?: string;
  /** Chỉ khi sửa: xoá bản ghi giọng đang có. */
  remove_audio?: boolean;
  source_event_id?: string | null;
  /** Viết từ gợi ý "viết lời dặn": các câu của gợi ý đó, để gợi ý không hiện lại. */
  hint_event_ids?: string[];
}

/** Chuyện bố mẹ hỏi nhiều lần trong tuần mà chưa có lời dặn. */
export interface NoteHint {
  question: string;
  count: number;
  last_asked_at: string;
  event_ids: string[];
  draft_answer: string | null;
  /** reply: câu con đã trả lời trước đó; assistant: câu trợ lý đã trả lời, cần xem lại cho đúng. */
  draft_from: 'reply' | 'assistant' | null;
}

export interface VoiceProfile {
  /** false: máy chủ chưa có dịch vụ tạo giọng. */
  enabled: boolean;
  status: VoiceStatus;
  provider: string | null;
  consented_at: string | null;
  error: string | null;
  updated_at: string | null;
}

export interface VoiceScript {
  consent: string;
  passage: string;
  min_seconds: number;
  max_seconds: number;
}

export type SpeechSource = { kind: 'reply' | 'note' | 'event'; id: string };

export interface NaturalVoice {
  id: string;
  name: string;
  description: string;
  gender: string;
}

/** Các giọng máy chủ có: giọng tự nhiên dựng sẵn, và giọng do máy tạo của từng người con. */
export interface VoicesInfo {
  natural_enabled: boolean;
  natural: NaturalVoice[];
  clone_enabled: boolean;
  family: { member_id: string; name: string; status: VoiceStatus }[];
}

/** Hồ sơ của bố mẹ (máy chủ mã hoá vì là thông tin sức khoẻ). Chuỗi rỗng khi chưa điền. */
export interface Profile {
  birth_year: number | null;
  address: string;
  health_conditions: string;
  allergies: string;
  blood_type: string;
  hospital: string;
  /** Nơi đăng ký bảo hiểm; không bao giờ ghi số thẻ. */
  insurance: string;
  notes: string;
  updated_at: string | null;
}

export type ProfileInput = Omit<Profile, 'updated_at'>;

/** Danh bạ tin cậy: người bố mẹ có thể cần gọi (bác sĩ, hàng xóm, tổ trưởng…). */
export interface Contact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  note: string;
  /** Hiện trong mục khẩn cấp của thẻ Thông tin. */
  emergency: boolean;
  /** Có nút gọi trên màn hình chính của bố mẹ. */
  show_on_parent_home: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface ContactInput {
  name: string;
  relation?: string;
  phone: string;
  note?: string;
  emergency?: boolean;
  show_on_parent_home?: boolean;
  position?: number;
}

export interface Appointment {
  id: string;
  /** Lịch hẹn của ai (thường là bố mẹ). */
  member_id: string | null;
  title: string;
  place: string;
  /** ISO 8601 có múi giờ. */
  starts_at: string;
  note: string;
  /** Nhắc trước bao nhiêu phút (tối đa 3 mốc). */
  reminders: number[];
  created_by: string | null;
  created_at: string;
}

export type CheckinStatus = 'good' | 'tired' | 'unwell' | 'missed';

/** Hỏi thăm một ngày của một người bố mẹ. `day` theo giờ Việt Nam (YYYY-MM-DD). */
export interface Checkin {
  id: string;
  member_id: string;
  member_name: string;
  day: string;
  status: CheckinStatus;
  answered_at: string | null;
}

/** Bản tin một ngày cho người con. `text` là đúng câu trong thông báo buổi tối. */
export interface Digest {
  day: string;
  questions: number;
  answered_by_hoicon: number;
  forwarded: number;
  waiting: number;
  red_alerts: number;
  checkins: { member_id: string; name: string; status: CheckinStatus }[];
  doses_taken: number;
  doses_missed: number;
  /** Số lần đo huyết áp hôm nay (không kèm con số). */
  blood_pressures: number;
  /** Chuyện hôm nay bố mẹ lại hỏi, nên viết lời dặn. */
  note_hint: string | null;
  tomorrow: { title: string; starts_at: string }[];
  text: string;
}

export interface AppointmentInput {
  member_id?: string | null;
  title: string;
  place?: string;
  starts_at: string;
  note?: string;
  reminders?: number[];
}

export interface SpeechResult {
  id: string;
  /** Đường dẫn tương đối, tải không cần khoá. */
  url: string;
  /** Giọng máy chủ thực sự dùng: 'child' thì phải hiện nhãn "Giọng con do máy tạo". */
  voice: 'default' | 'child';
  speaker: string | null;
}

export interface ScheduleItem {
  drug: string;
  dose: string;
  times: string[];
}

/** Trạng thái một giờ uống hôm nay. due: tới giờ, chưa bấm; missed: quá hạn chờ mà chưa bấm. */
export type DoseStatus = 'taken' | 'missed' | 'due' | 'upcoming';

export interface DoseSlot {
  /** Giờ uống của ai: hai người cùng uống lúc 07:00 thì có hai dòng. */
  member_id: string;
  time: string;
  drugs: string[];
  status: DoseStatus;
  recorded_at: string | null;
}

export interface DosesToday {
  day: string;
  slots: DoseSlot[];
}

export interface Medication {
  /** null: chưa rõ thuốc của ai (con chưa chọn), nên máy nào cũng hiện kèm lời dặn hỏi lại. Bản lưu cũ không có. */
  member_id?: string | null;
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

/** Chiêu lừa tuần này: một kịch bản và vài tin nhắn để tập nhận ra. */
export interface ScamLesson {
  /** Thứ Hai của tuần (YYYY-MM-DD, giờ Việt Nam). */
  week: string;
  scenario: ScamScenario;
  practice: { text: string; is_scam: boolean; why: string }[];
}

export type BloodPressureLevel = 'very_high' | 'high' | 'normal' | 'low';

export interface BloodPressureReading {
  systolic: number;
  diastolic: number;
  pulse: number | null;
  symptoms?: boolean;
}

export interface BloodPressureEntry {
  id: string;
  member_id: string;
  reading: BloodPressureReading;
  level: BloodPressureLevel;
  measured_at: string;
}

export interface PairingCode {
  code: string;
  member_id: string;
  expires_at: string;
}

export interface PrescriptionInput {
  member_id?: string | null;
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
  /** Bố mẹ chưa bấm "Đã uống" hai lần liền (gửi cho người con). */
  | { type: 'dose'; day: string; time: string }
  | { type: 'appointment'; id: string }
  /** Huyết áp rất cao, hoặc bố mẹ báo có dấu hiệu nguy hiểm (gửi cho người con). */
  | { type: 'blood_pressure'; member_id: string }
  | { type: 'checkin'; member_id: string; status: CheckinStatus; day: string }
  | { type: 'digest'; day: string }
  /** Lời nhắc hỏi thăm buổi sáng đặt trên máy bố mẹ. */
  | { type: 'checkin_reminder' }
  | { type: 'device'; member_id: string }
  /** Có thông tin quá 6 tháng chưa xem lại (gửi cho người con). */
  | { type: 'review'; count: number }
  /** Bố mẹ vừa báo một câu trả lời sai hoặc không phù hợp (gửi cho người con). */
  | { type: 'content_report'; event_id: string }
  /** Người con đề xuất giọng đọc mới (gửi cho bố mẹ). */
  | { type: 'voice_proposal' }
  /** Bố mẹ đã trả lời đề xuất giọng đọc (gửi cho người con đã đề xuất). */
  | { type: 'voice_answer'; approved: boolean }
  /** Một người con đã nhận việc bố mẹ nhờ (gửi cho các con khác đã được báo). */
  | { type: 'claim'; event_id: string };

export type StaleKind = 'note' | 'contact' | 'profile' | 'prescription';

/** Thông tin quá 6 tháng chưa sửa hay xem lại. */
export interface StaleItem {
  kind: StaleKind;
  id: string;
  title: string;
  last_checked_at: string;
}

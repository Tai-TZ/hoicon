/** Khoá lưu trên máy. Khoá đăng nhập nằm trong SecureStore; các thứ còn lại trong AsyncStorage. */
export const SECURE_TOKEN_KEY = 'hoicon.token';

export const StorageKeys = {
  /** Bản sao gần nhất của `/me`, để mở app khi mất mạng vẫn có tên và số điện thoại để gọi. */
  me: 'hoicon.me',
  /** id câu trả lời cuối cùng máy bố mẹ đã nhận. */
  replyCursor: 'hoicon.replyCursor.v2',
  /** Vài lời con nhắn gần đây, mới nhất đứng đầu. */
  recentReplies: 'hoicon.recentReplies',
  /** Câu người con đã trả lời cho từng cảnh báo (chỉ lưu trên máy con). */
  sentReplies: 'hoicon.sentReplies',
  medications: 'hoicon.medications',
  /** Danh bạ tin cậy, lịch hẹn, hồ sơ bố mẹ: lưu bản sao để thẻ Thông tin mở được cả khi mất mạng. */
  contacts: 'hoicon.contacts',
  appointments: 'hoicon.appointments',
  profiles: 'hoicon.profiles',
  /** Ngày (giờ Việt Nam) máy bố mẹ đã hiện màn hình hỏi thăm, để không hỏi hai lần trong ngày. */
  checkinAskedDay: 'hoicon.checkinAskedDay',
  /** Các lần đo huyết áp gần đây của máy này. */
  bloodPressure: 'hoicon.bloodPressure',
  /** Số đo huyết áp chưa gửi được vì mất mạng. */
  pressureOutbox: 'hoicon.pressureOutbox',
  /** Bài "chiêu lừa tuần này" và tuần đã xem xong. */
  scamLesson: 'hoicon.scamLesson',
  scamLessonDone: 'hoicon.scamLessonDone',
  /** Bố mẹ đã xem màn hình giải thích thông báo. */
  notifyIntroDone: 'hoicon.notifyIntroDone',
} as const;

/** Khoá của bản demo cũ (chọn vai bằng nút), xoá khi gặp. */
export const LEGACY_KEYS = ['hoicon.role', 'hoicon.replyCursor', 'hoicon.lastReply'];

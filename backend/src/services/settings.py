"""Cài đặt lưu dạng JSON trong families.settings và members.settings, đọc qua các khuôn dưới đây.

Dữ liệu cũ thiếu trường thì lấy mặc định; dữ liệu hỏng thì dùng toàn bộ mặc định thay vì làm hỏng request.
"""

from datetime import datetime, time, timedelta
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, field_validator, model_validator

from src.core.clock import VIETNAM

Clock = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
TEXT_SCALES = (1.0, 1.15, 1.3)


class FamilySettings(BaseModel):
    """Cài đặt cho máy bố mẹ. Người con chỉnh từ xa; bố mẹ không phải vào màn hình cài đặt nào."""

    # Giọng đọc câu trả lời trên máy bố mẹ: giọng của máy, giọng tự nhiên của server, hay giọng nhân bản của con.
    voice: Literal["device", "natural", "child"] = "device"
    child_voice_member_id: str | None = None
    # False: giọng con chỉ đọc lời con viết (câu trả lời, lời dặn). True: đọc cả câu trả lời thường của trợ lý.
    # Không bao giờ đọc cảnh báo Đỏ, lừa đảo, cấp cứu bằng giọng con.
    child_voice_for_answers: bool = False
    speech_rate: float = Field(default=0.9, ge=0.7, le=1.3)
    text_scale: float = 1.0
    # Câu trợ lý không trả lời được thì chuyển cho người con.
    forward_unanswered: bool = True
    # Giọng tự nhiên có sẵn của máy chủ giọng (id trong GET /voices); None: giọng mặc định của máy chủ.
    natural_voice: str | None = None
    # Lời của người con nào thì đọc bằng giọng nhân bản của chính người đó (nếu đã có); không thì đọc giọng chung.
    own_voice_for_replies: bool = True
    # Hỏi thăm mỗi sáng (giờ Việt Nam): máy bố mẹ hỏi lúc checkin_time; tới checkin_deadline chưa trả lời thì báo con.
    checkin_enabled: bool = True
    checkin_time: Clock = "09:00"
    checkin_deadline: Clock = "12:00"
    # Xác nhận uống thuốc: quá giờ uống dose_grace_minutes phút chưa bấm "Đã uống" thì ghi bỏ lỡ;
    # bỏ lỡ hai lần liền thì báo con.
    dose_check_enabled: bool = True
    dose_grace_minutes: int = Field(default=120, ge=30, le=360)
    # Phân công giữa các con (src/services/duty.py): việc không khẩn báo người trực trước, quá handoff_minutes
    # chưa ai xem thì chuyển người tiếp theo. Đỏ luôn báo mọi người cùng lúc.
    duty_enabled: bool = False
    # Thứ tự các con; người chưa có trong danh sách xếp cuối, theo ngày vào gia đình.
    duty_order: list[str] = Field(default_factory=list, max_length=20)
    # Đổi người trực mỗi tuần (thứ Hai, giờ Việt Nam), xoay vòng theo duty_order.
    duty_rotate_weekly: bool = False
    handoff_minutes: int = Field(default=30, ge=10, le=240)

    @model_validator(mode="after")
    def _deadline_after_time(self) -> "FamilySettings":
        if self.checkin_deadline <= self.checkin_time:
            raise ValueError("Giờ báo con phải sau giờ hỏi thăm")
        return self

    @field_validator("text_scale")
    @classmethod
    def _scale(cls, value: float) -> float:
        if value not in TEXT_SCALES:
            raise ValueError("Cỡ chữ chỉ được là 1.0, 1.15 hoặc 1.3")
        return value

    @classmethod
    def load(cls, raw: dict[str, Any] | None) -> "FamilySettings":
        try:
            return cls.model_validate(raw or {})
        except ValidationError:
            return cls()


class FamilySettingsPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    voice: Literal["device", "natural", "child"] | None = None
    child_voice_member_id: str | None = None
    child_voice_for_answers: bool | None = None
    speech_rate: float | None = Field(default=None, ge=0.7, le=1.3)
    text_scale: float | None = None
    forward_unanswered: bool | None = None
    natural_voice: str | None = None
    own_voice_for_replies: bool | None = None
    checkin_enabled: bool | None = None
    checkin_time: Clock | None = None
    checkin_deadline: Clock | None = None
    dose_check_enabled: bool | None = None
    dose_grace_minutes: int | None = Field(default=None, ge=30, le=360)
    duty_enabled: bool | None = None
    duty_order: list[Annotated[str, StringConstraints(max_length=32)]] | None = Field(default=None, max_length=20)
    duty_rotate_weekly: bool | None = None
    handoff_minutes: int | None = Field(default=None, ge=10, le=240)


class MemberSettings(BaseModel):
    # Giờ yên tĩnh (giờ Việt Nam): thông báo không khẩn chờ tới hết giờ; Đỏ và câu trả lời vẫn tới ngay.
    quiet_start: Clock | None = None
    quiet_end: Clock | None = None
    # Bản tin buổi tối cho người con (giờ Việt Nam).
    digest_enabled: bool = True
    digest_time: Clock = "20:00"

    @model_validator(mode="after")
    def _both_or_none(self) -> "MemberSettings":
        if (self.quiet_start is None) != (self.quiet_end is None):
            raise ValueError("Cần cả giờ bắt đầu và giờ kết thúc, hoặc bỏ cả hai")
        return self

    @classmethod
    def load(cls, raw: dict[str, Any] | None) -> "MemberSettings":
        try:
            return cls.model_validate(raw or {})
        except ValidationError:
            return cls()

    def quiet_until(self, now: datetime) -> datetime | None:
        """Đang trong giờ yên tĩnh thì trả thời điểm hết giờ (UTC), không thì None. Hỗ trợ khoảng qua nửa đêm."""
        if not self.quiet_start or not self.quiet_end or self.quiet_start == self.quiet_end:
            return None
        local = now.astimezone(VIETNAM)
        start, end = time.fromisoformat(self.quiet_start), time.fromisoformat(self.quiet_end)
        current = local.time()
        inside = start <= current < end if start < end else current >= start or current < end
        if not inside:
            return None
        finish = local.replace(hour=end.hour, minute=end.minute, second=0, microsecond=0)
        if finish <= local:
            finish += timedelta(days=1)
        return finish.astimezone(now.tzinfo)


class MemberSettingsPatch(BaseModel):
    """Chỉ đổi những trường gửi lên; gửi null cho giờ yên tĩnh là tắt giờ yên tĩnh."""

    model_config = ConfigDict(extra="forbid")

    quiet_start: Clock | None = None
    quiet_end: Clock | None = None
    digest_enabled: bool | None = None
    digest_time: Clock | None = None

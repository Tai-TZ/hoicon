"""Chiêu lừa tuần này: mỗi tuần một kịch bản, kèm vài tin nhắn để tập nhận ra.

Có bài tập chứ không chỉ có chữ để đọc: nghiên cứu ngẫu nhiên của Robb và Wendel (PMC9786522) thấy xem tin giả rồi
được chỉ ra chỗ sai thì nhận biết tốt hơn, mà không làm người ta nghi cả tin thật. Vì vậy bài nào cũng có một tin
bình thường. Không chấm điểm, không xếp hạng.

`tests/services/test_lessons.py` chạy bộ luật trên từng tin: tin lừa phải bị bắt, tin thường không được báo Đỏ.
"""

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass(frozen=True)
class Practice:
    text: str
    is_scam: bool
    why: str


@dataclass(frozen=True)
class Lesson:
    scenario: str  # khoá trong SCENARIOS
    practice: tuple[Practice, ...]


def _scam(text: str, why: str) -> Practice:
    return Practice(text, True, why)


def _fine(text: str, why: str) -> Practice:
    return Practice(text, False, why)


LESSONS: tuple[Lesson, ...] = (
    Lesson(
        "free_tour",
        (
            _scam(
                "Mời bác đi lễ chùa miễn phí, dự hội thảo tri ân. Bác mua hàng bao nhiêu công ty hoàn tiền bấy nhiêu.",
                "Trả lại tiền vài lần đầu là để mình tin, rồi họ bán món đắt và không trả nữa.",
            ),
            _fine(
                "Chủ nhật này tổ dân phố họp ở nhà văn hoá lúc 8 giờ, mời bác tới dự.",
                "Tin này chỉ mời họp, không bảo nộp tiền hay mua gì.",
            ),
        ),
    ),
    Lesson(
        "deepfake",
        (
            _scam(
                "Vừa gọi video thấy mặt con, hình mờ, kêu mạng yếu rồi nhắn: chuyển khoản gấp cho con 10 triệu.",
                "Hình và giọng làm giả được. Cúp máy, tự gọi lại số quen của con.",
            ),
            _fine("Tối nay con về muộn, cả nhà ăn cơm trước nhé.", "Con chỉ báo về muộn, không xin gì."),
        ),
    ),
    Lesson(
        "police",
        (
            _scam(
                "Tôi là công an, bà liên quan vụ án rửa tiền, chuyển tiền vào tài khoản tạm giữ để xác minh.",
                "Công an không làm việc qua điện thoại và không bắt chuyển tiền.",
            ),
            _fine(
                "Ngày mai con đưa mẹ đi khám mắt nhé.",
                "Con đi cùng mẹ, không bảo chuyển tiền hay đọc mã.",
            ),
        ),
    ),
    Lesson(
        "bank",
        (
            _scam(
                "Ngân hàng báo tài khoản sắp bị khoá, bấm vào đường link và nhập mã OTP để mở lại.",
                "Ngân hàng không bao giờ xin mã OTP.",
            ),
            _fine("Sáng mai con chở mẹ ra quầy gửi tiết kiệm.", "Con đi cùng, ra tận quầy là cách an toàn."),
        ),
    ),
    Lesson(
        "delivery",
        (
            _scam(
                "Bưu phẩm của bạn bị giữ lại, bấm vào đường link để đóng phí 20 nghìn trong hôm nay.",
                "Đường link lạ là để lấy thông tin tài khoản. Phí nhỏ chỉ là cái cớ.",
            ),
            _fine("Con gửi về cho mẹ một thùng cam, chiều có người mang tới.", "Con báo trước, mẹ không phải trả gì."),
        ),
    ),
    Lesson(
        "new_number",
        (
            _scam(
                "Mẹ ơi con đổi số rồi, máy cũ hỏng, mẹ chuyển khoản giúp con 5 triệu vào tài khoản này.",
                "Gọi vào số cũ của con để hỏi trước đã.",
            ),
            _fine("Mẹ ơi cuối tuần con về ăn cơm nhé.", "Tin hỏi thăm bình thường, không xin gì."),
        ),
    ),
    Lesson(
        "electricity",
        (
            _scam(
                "Nhà bà nợ tiền điện, hôm nay sẽ cắt điện. Cài ứng dụng theo đường link này để thanh toán.",
                "Điện lực không gọi điện bắt cài ứng dụng.",
            ),
            _fine("Mai cả ngõ mất điện từ 8 giờ tới 11 giờ để sửa dây.", "Chỉ báo lịch, không đòi tiền."),
        ),
    ),
    Lesson(
        "social_insurance",
        (
            _scam(
                "Bác được tăng lương hưu, cài ứng dụng bảo hiểm xã hội theo đường link này để nhận.",
                "Muốn biết lương hưu thì hỏi thẳng ở phường, xã.",
            ),
            _fine("Mẹ nhớ mang thẻ đi khám sáng mai nhé.", "Con nhắc việc đi khám, không bảo cài gì."),
        ),
    ),
    Lesson(
        "prize",
        (
            _scam(
                "Chúc mừng bà trúng thưởng xe máy, nộp phí 2 triệu để nhận giải.",
                "Trúng thưởng thật không bắt đóng tiền trước.",
            ),
            _fine("Hội phụ nữ tặng quà Tết cho các bà ở nhà văn hoá.", "Nhận trực tiếp ở nơi quen, không mất tiền."),
        ),
    ),
    Lesson(
        "investment",
        (
            _scam(
                "Gói đầu tư lãi 5% mỗi tháng, chuyển khoản hôm nay là nhận lãi ngay, đừng nói với ai.",
                "Lãi cao bất thường, lại dặn giấu người nhà, là dấu hiệu lừa đảo.",
            ),
            _fine(
                "Mẹ có sổ tiết kiệm sắp tới hạn, cuối tuần con đưa mẹ ra quầy.", "Con đi cùng, làm trực tiếp ở quầy."
            ),
        ),
    ),
)

# Thứ Hai của tuần bắt đầu dạy bài đầu tiên.
FIRST_WEEK = date(2026, 12, 21)


def lesson_for(day: date) -> tuple[date, Lesson]:
    """(thứ Hai của tuần, bài của tuần đó). Hết bài thì quay lại từ đầu."""
    monday = day - timedelta(days=day.weekday())
    return monday, LESSONS[(monday - FIRST_WEEK).days // 7 % len(LESSONS)]

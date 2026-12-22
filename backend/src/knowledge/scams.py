"""Hiểu biết về lừa đảo, tổng hợp từ cảnh báo của Bộ Công an, Hiệp hội An ninh mạng Quốc gia và báo chí (2025–2026).

Một nguồn duy nhất cho: bộ phân tích bằng luật, prompt của LLM và màn hình "Các chiêu lừa hay gặp" trong app.
Khi có kịch bản mới: thêm vào SCENARIOS, thêm câu mẫu vào tests/services/test_rules.py, chạy lại test.

Cách viết mẫu (`patterns`): chữ thường, có dấu. Mẫu từ hai chữ trở lên tự khớp cả khi gõ không dấu
("chuyen tien"); mẫu một chữ chỉ khớp khi có dấu, vì bỏ dấu dễ nhầm ("gấp" và "gặp" đều thành "gap").
Mẫu bắt đầu bằng "re:" là biểu thức chính quy, chạy trên chữ thường có dấu.
"""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Sign:
    key: str
    label: str  # nhãn ngắn hiện trên app, ví dụ "Đòi chuyển tiền"
    phrase: str  # cụm từ ghép vào câu trả lời đọc to, ví dụ "đòi chuyển tiền"
    description: str
    action: str | None  # việc cần làm tương ứng, tối đa 8 từ
    patterns: tuple[str, ...]
    # Dấu hiệu "đòi hỏi": một mình nó đã đủ để không được coi là an toàn.
    risky_request: bool = False


@dataclass(frozen=True)
class Scenario:
    key: str
    title: str
    description: str
    advice: str  # một câu đọc to cho bố mẹ
    examples: tuple[str, ...]
    # Mỗi nhóm là một tập từ; kịch bản khớp khi MỌI nhóm đều có ít nhất một từ xuất hiện.
    groups: tuple[tuple[str, ...], ...] = field(default_factory=tuple)


SIGNS: tuple[Sign, ...] = (
    Sign(
        key="urgency",
        label="Giục làm ngay",
        phrase="giục làm ngay",
        description="Ép làm ngay hôm nay, doạ khoá, cắt, huỷ, phạt nếu chậm.",
        action=None,
        patterns=(
            "ngay hôm nay",
            "ngay lập tức",
            "ngay bây giờ",
            "trong hôm nay",
            "trong ngày",
            "khẩn cấp",
            "gấp",
            "kẻo không kịp",
            "không kịp",
            "quá hạn",
            "bị khoá",
            "bị khóa",
            "sẽ khoá",
            "sẽ khóa",
            "tạm khoá",
            "tạm khóa",
            "cắt điện",
            "cắt nước",
            "bị phạt",
            "re:trong vòng \\d+ ?(giờ|phút|tiếng)",
        ),
    ),
    Sign(
        key="secrecy",
        label="Bắt giữ bí mật",
        phrase="dặn giữ bí mật",
        description="Dặn không được nói với ai, kể cả con cái.",
        action="Kể ngay cho con biết",
        patterns=(
            "bí mật",
            "không được nói",
            "không nói với ai",
            "đừng nói với",
            "không cho ai biết",
            "không được kể",
            "kể cả con cái",
            "kể cả người nhà",
        ),
    ),
    Sign(
        key="credentials",
        label="Xin mã OTP, giấy tờ",
        phrase="xin mã OTP hoặc giấy tờ",
        description="Xin mã OTP, mật khẩu, ảnh căn cước, quét khuôn mặt. Không ai được xin những thứ này.",
        action="Không đọc mã OTP cho ai",
        patterns=(
            "otp",
            "mã xác nhận",
            "mã xác thực",
            "mã xác minh",
            "mật khẩu",
            "mã pin",
            "căn cước",
            "cccd",
            "chứng minh nhân dân",
            "quét khuôn mặt",
            "xác thực khuôn mặt",
            "sinh trắc học",
            "chụp ảnh khuôn mặt",
        ),
        risky_request=True,
    ),
    Sign(
        key="link_install",
        label="Bắt bấm link, cài app",
        phrase="bắt bấm đường link hoặc cài ứng dụng",
        description="Gửi đường link lạ, file cài đặt, mã QR, app gửi qua Zalo.",
        action="Không bấm vào đường link",
        patterns=(
            "re:https?://",
            "re:www\\.",
            "re:\\.apk\\b",
            "đường link",
            "đường dẫn",
            "bấm vào link",
            "bấm link",
            "nhấn vào link",
            "truy cập link",
            "tải app",
            "cài app",
            "tải ứng dụng",
            "cài ứng dụng",
            "cài đặt ứng dụng",
            "mã qr",
            "quét mã",
        ),
        risky_request=True,
    ),
    Sign(
        key="money",
        label="Đòi chuyển tiền",
        phrase="đòi chuyển tiền",
        description='Chuyển tiền vào tài khoản cá nhân, "tài khoản tạm giữ", mua thẻ cào, đưa tiền mặt cho người lạ.',
        action="Không chuyển tiền",
        patterns=(
            "chuyển tiền",
            "chuyển khoản",
            "số tài khoản",
            "stk",
            "nạp tiền",
            "thẻ cào",
            "tài khoản tạm giữ",
            "tạm giữ tiền",
            "đóng phí",
            "nộp phí",
            "nộp phạt",
            "đặt cọc",
            "vay tiền",
            "mượn tiền",
            "gửi tiền",
            "chuyển gấp",
            "phí nhận",
            "chuyển giúp",
            # "đóng 2 triệu phí", "nộp 500 nghìn tiền phạt"
            "re:(đóng|nộp|chuyển)\\s+[\\d.,]+\\s*(triệu|tr|nghìn|ngàn|k|đồng|đ)\\b",
            # "chuyển cho con 5 triệu", "chuyển vào đây 2tr"
            "re:chuyển(\\s+\\S+){1,3}\\s+[\\d.,]+\\s*(triệu|tr|nghìn|ngàn|k|đồng|đ)\\b",
        ),
        risky_request=True,
    ),
    Sign(
        key="channel_switch",
        label="Rủ sang Zalo, gọi video",
        phrase="rủ chuyển sang Zalo hoặc gọi video",
        description="Đang gọi thì bảo kết bạn Zalo, Messenger, Telegram hoặc gọi video.",
        action="Không kết bạn với người lạ",
        patterns=(
            "kết bạn zalo",
            "qua zalo",
            "nhắn zalo",
            "nhắn qua zalo",
            "chuyển sang zalo",
            "gọi video",
            "messenger",
            "telegram",
            "kết bạn với",
        ),
    ),
    Sign(
        key="impostor",
        label="Xưng người quen, số lạ",
        phrase="xưng là người quen nhưng gửi từ số lạ",
        description="Tin xưng tên người trong danh bạ gia đình (con cháu, bác sĩ quen…) nhưng từ số chưa lưu, "
        "hoặc báo vừa đổi số. Kiểu chiếm Zalo, giả người thân rất hay gặp.",
        action="Gọi số cũ đã lưu để hỏi",
        # Không tìm bằng mẫu chữ: so với danh bạ của từng gia đình (src/services/analysis/impostor.py).
        patterns=(),
    ),
)

SCENARIOS: tuple[Scenario, ...] = (
    Scenario(
        key="police",
        title="Mạo danh công an, viện kiểm sát, toà án",
        description='Báo liên quan vụ án ma tuý, rửa tiền; bắt chuyển tiền để "xác minh".',
        advice="Công an không bao giờ làm việc qua điện thoại hay bắt chuyển tiền.",
        examples=("Bà liên quan đến đường dây rửa tiền, phải chuyển tiền vào tài khoản tạm giữ để xác minh.",),
        groups=(("công an", "viện kiểm sát", "toà án", "tòa án", "cảnh sát", "cơ quan điều tra", "lệnh bắt"),),
    ),
    Scenario(
        key="relative_emergency",
        title='Người thân "đang cấp cứu", "bị tai nạn"',
        description="Người lạ gọi báo con cháu đang cấp cứu, đòi chuyển tiền gấp để mổ.",
        advice="Gọi thẳng cho con để hỏi, chỉ con mới xác nhận được.",
        examples=("Con trai cô bị tai nạn đang cấp cứu, cần chuyển gấp 30 triệu để mổ.",),
        groups=(
            ("cấp cứu", "tai nạn", "nhập viện", "phẫu thuật", "mổ gấp", "bị bắt"),
            ("con", "cháu", "chồng", "vợ", "người nhà"),
        ),
    ),
    Scenario(
        key="electricity",
        title="Mạo danh điện lực",
        description="Báo nợ tiền điện, sắp cắt điện, bắt cài app điện lực mới.",
        advice="Điện lực không gọi điện bắt cài ứng dụng hay chuyển tiền vào tài khoản cá nhân.",
        examples=("Nhà bà nợ tiền điện, hôm nay sẽ cắt điện, cài app EVN mới để thanh toán.",),
        # Nhắc tới tiền điện thôi thì chưa phải kịch bản ("chuyển khoản tiền điện cho tổ trưởng như mọi tháng"):
        # phải có thêm doạ cắt điện, báo nợ, hoặc bắt cài app, bấm link.
        groups=(
            ("điện lực", "evn", "tiền điện", "cắt điện"),
            (
                "cắt điện",
                "ngừng cấp điện",
                "nợ tiền điện",
                "nợ cước",
                "quá hạn",
                "app",
                "ứng dụng",
                "link",
                "đường link",
                "hoàn tiền",
            ),
        ),
    ),
    Scenario(
        key="bank",
        title="Mạo danh ngân hàng",
        description='Xin OTP, "cập nhật sinh trắc học", báo tài khoản cần xác minh.',
        advice="Ngân hàng không bao giờ xin mã OTP. Muốn hỏi thì ra quầy hoặc gọi số in sau thẻ.",
        examples=("Tài khoản của bạn sẽ bị khoá nếu không cập nhật sinh trắc học tại đường link sau.",),
        groups=(("ngân hàng", "vietcombank", "agribank", "bidv", "vietinbank", "techcombank", "tài khoản của bạn"),),
    ),
    Scenario(
        key="vneid",
        title="Bắt cài VNeID, dịch vụ công qua link",
        description='Gửi đường link riêng để "cập nhật định danh điện tử".',
        advice="VNeID chỉ tải từ App Store hoặc CH Play, không cài qua đường link ai gửi.",
        examples=("Ông cần cập nhật định danh điện tử mức 2, bấm vào đường link để cài VNeID.",),
        groups=(("vneid", "định danh điện tử", "dịch vụ công", "cổng dịch vụ"),),
    ),
    Scenario(
        key="social_insurance",
        title="Mạo danh bảo hiểm xã hội",
        description='Bắt cài app để "nhận lương hưu tăng thêm", "hoàn tiền bảo hiểm".',
        advice="Bảo hiểm xã hội không gọi điện bắt cài ứng dụng. Hỏi thẳng ở phường, xã.",
        examples=("Bác được tăng lương hưu, cài ứng dụng bảo hiểm xã hội theo link để nhận.",),
        groups=(("bảo hiểm xã hội", "bhxh", "lương hưu", "bảo hiểm y tế"),),
    ),
    Scenario(
        key="free_tour",
        title="Du lịch miễn phí, hội thảo tri ân",
        description="Mời đi lễ, đi chơi miễn phí rồi đưa vào hội thảo bán hàng. Vài lần đầu mua xong được trả lại "
        "tiền để tin, sau đó bán thực phẩm chức năng giá cao và không trả lại nữa.",
        advice="Đi chơi miễn phí mà bảo nộp tiền mua hàng thì đừng mua, kể cả khi họ hứa trả lại tiền.",
        examples=("Mời bác đi lễ chùa miễn phí, dự hội thảo tri ân, mua hàng được hoàn tiền ngay tại chỗ.",),
        groups=(
            (
                "du lịch miễn phí",
                "đi chơi miễn phí",
                "đi lễ miễn phí",
                "đi lễ chùa miễn phí",
                "tham quan miễn phí",
                "chuyến đi miễn phí",
                "hội thảo",
                "tri ân",
            ),
            ("mua hàng", "hoàn tiền", "hoàn lại tiền", "trả lại tiền", "thực phẩm chức năng", "mua sản phẩm"),
        ),
    ),
    Scenario(
        key="prize",
        title="Trúng thưởng, quà tri ân",
        description="Báo trúng thưởng, muốn nhận phải đóng phí hoặc mua thẻ cào.",
        advice="Trúng thưởng thật không bao giờ bắt đóng tiền trước.",
        examples=("Chúc mừng bà trúng xe máy SH, đóng phí 2 triệu để nhận giải.",),
        groups=(("trúng thưởng", "trúng giải", "quà tri ân", "nhận quà", "khách hàng may mắn", "phần thưởng"),),
    ),
    Scenario(
        key="investment",
        title='Đầu tư lãi cao, "gói tiết kiệm nội bộ"',
        description="Mời đầu tư, gửi tiết kiệm lãi rất cao, rút được ngay.",
        advice="Lãi cao bất thường gần như chắc chắn là lừa đảo.",
        examples=("Gói tiết kiệm nội bộ lãi 5% mỗi tháng, chỉ dành cho người quen.",),
        groups=(("đầu tư", "lãi suất cao", "lãi cao", "lợi nhuận", "tiết kiệm nội bộ", "hoa hồng"),),
    ),
    Scenario(
        key="deepfake",
        title="Giả giọng, giả hình người thân",
        description="Gọi video ngắn, mờ, kêu mạng yếu, rồi nhắn xin tiền.",
        advice="Cúp máy rồi tự gọi lại số quen của người thân để hỏi.",
        examples=("Mẹ ơi con đây, mạng yếu quá không nghe rõ, mẹ chuyển giúp con 10 triệu nhé.",),
        groups=(("gọi video", "video call"), ("mạng yếu", "không rõ", "bị mờ", "mất sóng")),
    ),
    Scenario(
        key="delivery",
        title="Giao hàng, bưu điện, shipper giả",
        description="Gửi đường link báo có bưu phẩm, đơn hàng cần xác nhận hoặc đóng phí.",
        advice="Không bấm đường link lạ. Hỏi lại người gửi hoặc bưu điện bằng số quen.",
        examples=("Bưu phẩm của bạn bị giữ lại, bấm link để cập nhật địa chỉ và đóng phí.",),
        groups=(("giao hàng", "bưu điện", "bưu phẩm", "bưu kiện", "shipper", "đơn hàng"),),
    ),
    Scenario(
        key="hijacked_account",
        title="Zalo, Facebook người quen bị chiếm",
        description="Tài khoản người quen nhắn vay tiền vào số tài khoản tên người khác.",
        advice="Gọi điện thẳng cho người đó để hỏi trước khi chuyển.",
        examples=("Chị ơi em đang kẹt, chuyển giúp em 5 triệu vào tài khoản này, mai em trả.",),
        groups=(("vay tiền", "mượn tiền", "cho em mượn", "cho mượn", "kẹt tiền"),),
    ),
    Scenario(
        key="new_number",
        title="Giả người nhà vừa đổi số",
        description="Số lạ xưng là con cháu, báo mất máy hoặc đổi số, dặn lưu số mới rồi nhờ chuyển tiền.",
        advice="Gọi vào số cũ của người nhà để hỏi trước khi tin số mới.",
        examples=("Mẹ ơi con đổi số rồi, máy cũ hỏng, mẹ lưu số này nhé, chuyển giúp con 5 triệu.",),
        groups=(
            (
                "đổi số",
                "số mới",
                "đổi sim",
                "lưu số này",
                "mất điện thoại",
                "mất máy",
                "hỏng điện thoại",
                "điện thoại hỏng",
                "máy cũ hỏng",
            ),
            ("con", "cháu", "em", "anh", "chị", "mẹ", "bố"),
        ),
    ),
    Scenario(
        key="ward_official",
        title="Giả cán bộ phường, xã",
        description="Báo được nhận tiền hỗ trợ, trợ cấp, hoàn tiền, bắt cung cấp thông tin.",
        advice="Muốn biết có chế độ gì thì hỏi thẳng ở uỷ ban phường, xã.",
        examples=("Bác thuộc diện được hỗ trợ 3 triệu, đọc mã xác nhận để cán bộ chuyển tiền.",),
        groups=(("cán bộ phường", "cán bộ xã", "uỷ ban", "ủy ban", "tiền hỗ trợ", "trợ cấp", "hoàn tiền"),),
    ),
)

# Dấu hiệu cấp cứu do chính bố mẹ kể. "cấp cứu" một mình không tính: kẻ lừa đảo hay nói "con bà đang cấp cứu".
EMERGENCY_TERMS: tuple[str, ...] = (
    "đau ngực",
    "tức ngực",
    "khó thở",
    "không thở được",
    "méo miệng",
    "nói khó",
    "nói ngọng",
    "yếu nửa người",
    "liệt nửa người",
    "tê nửa người",
    "đột quỵ",
    "ngã không dậy",
    "ngã không đứng dậy",
    "re:ngã\\b.{0,40}không\\s+(đứng\\s+)?dậy",
    "lịm đi",
    "gọi không dậy",
    "gọi không tỉnh",
    "không tỉnh",
    "bất tỉnh",
    "ngất",
    "chảy máu nhiều",
    "bỏng nặng",
    "co giật",
)

# Câu hỏi giờ giấc: bộ luật trả lời được mà không cần AI.
TIME_QUESTIONS: tuple[str, ...] = (
    "thứ mấy",
    "ngày mấy",
    "ngày bao nhiêu",
    "mấy giờ",
    "hôm nay là ngày",
    "bây giờ là",
    "mùng mấy",
    "mồng mấy",
    "âm lịch ngày",
    "ngày âm lịch",
)

OFFICIAL_ADVICE = (
    "Dừng lại; tự gọi lại bằng số đã biết (con, ngân hàng, cơ quan); không chuyển tiền, không đọc OTP khi chưa "
    "xác minh. Gặp chuyện liên quan công an thì đến công an phường gần nhất hoặc gọi 113."
)

SIGN_BY_KEY = {sign.key: sign for sign in SIGNS}
SCENARIO_BY_KEY = {scenario.key: scenario for scenario in SCENARIOS}

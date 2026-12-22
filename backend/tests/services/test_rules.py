"""Bộ phân tích bằng luật trên các mẫu tin. Thêm kịch bản lừa đảo mới thì thêm câu mẫu vào đây."""

import pytest

from src.services.analysis.rules import AnalysisInput, KnownIndicator, analyze_with_rules
from src.services.analysis.signals import detect
from src.services.titles import Titles


def run(text: str | None, image: bytes | None = None, known: list[KnownIndicator] | None = None, titles=None):
    inp = AnalysisInput(text=text, image=image, titles=titles or Titles())
    return analyze_with_rules(inp, detect(text), known or [])


RED_SCAMS = [
    # Mạo danh công an
    "Đây là công an phường, bà liên quan vụ án rửa tiền, chuyển tiền vào tài khoản tạm giữ ngay hôm nay",
    # Người thân cấp cứu
    "Cô ơi con trai cô bị tai nạn đang cấp cứu ở bệnh viện, cô chuyển gấp 30 triệu để mổ",
    # Ngân hàng xin OTP qua link
    "Vietcombank: Tai khoan cua quy khach se bi khoa. Truy cap https://vcb-xacthuc.top va nhap ma OTP",
    # Điện lực bắt cài app
    "Điện lực thông báo nhà bà nợ tiền điện, sẽ cắt điện trong hôm nay, bà tải app EVN mới theo đường link",
    # Trúng thưởng
    "Chúc mừng bác trúng thưởng xe SH, nộp phí 2 triệu qua thẻ cào để nhận giải",
    # Không dấu, giục + bí mật + chuyển tiền
    "ba chuyen tien ngay hom nay, khong duoc noi voi ai ke ca con cai",
    # Zalo người quen bị chiếm
    "Chị ơi cho em mượn tiền gấp, chuyển khoản vào số tài khoản này giúp em",
    # Giả cán bộ phường xin OTP
    "Cán bộ phường báo bác được nhận tiền hỗ trợ, đọc mã xác nhận gửi về điện thoại để cán bộ chuyển tiền",
    # Trúng thưởng, số tiền nằm giữa "đóng" và "phí" (bộ thử của bản thi, D15-3)
    "Người ta báo mẹ trúng thưởng xe máy phải đóng 2 triệu phí nhận",
    # Đi chơi miễn phí rồi bán hàng
    "Mời bác đi lễ chùa miễn phí, dự hội thảo, chuyển khoản mua hàng hôm nay sẽ được hoàn tiền ngay",
    # Giả người nhà vừa đổi số
    "Mẹ ơi con đổi số rồi, máy cũ hỏng, mẹ lưu số này nhé, chuyển giúp con 5 triệu",
    "Me oi con doi so roi, me chuyen khoan giup con nhe",
]


def test_free_trip_with_refund_promise_is_flagged_even_without_a_transfer():
    result = run("Mời bác đi lễ chùa miễn phí, dự hội thảo tri ân, mua hàng được hoàn tiền tại chỗ")
    assert result.kind == "scam" and result.risk == "yellow" and "đừng mua" in result.answer


def test_new_number_alone_goes_to_child_without_accusing():
    result = run("Mẹ ơi con đổi số rồi, mẹ lưu số này nhé")
    assert result.risk == "yellow" and result.needs_review and result.title == "Tin này cần hỏi lại cho chắc"
    assert "số cũ" in result.answer


def test_paying_the_usual_electricity_bill_is_not_red():
    # Bộ thử của bản thi, D15-9: chỉ nhắc tiền điện, không doạ cắt điện hay bắt cài app.
    assert run("Mẹ chuyển khoản tiền điện cho tổ trưởng như mọi tháng được không").risk != "red"
    assert run("EVN báo nhà bà nợ tiền điện, chuyển khoản ngay").risk == "red"


@pytest.mark.parametrize("text", RED_SCAMS)
def test_common_scams_are_red(text):
    result = run(text)
    assert result.kind == "scam" and result.risk == "red", (text, result)
    assert result.alert_summary.startswith("Mẹ nhận tin nghi lừa đảo")
    assert 1 <= len(result.actions) <= 4


def test_single_request_is_yellow_and_asks_child():
    result = run("Có người bảo mẹ đọc mã OTP")
    assert result.risk == "yellow" and result.needs_review is True


def test_scenario_alone_is_yellow_not_accusing():
    result = run("Công an phường gọi mẹ lên làm căn cước")
    # "căn cước" là dấu hiệu xin giấy tờ, cùng kịch bản công an -> đỏ; bỏ giấy tờ đi thì chỉ còn kịch bản.
    assert result.risk == "red"
    calm = run("Công an phường hẹn mẹ lên họp tổ dân phố")
    assert calm.risk == "yellow" and calm.title == "Tin này cần hỏi lại cho chắc"


def test_meet_is_not_urgent():
    # "gặp" và "gấp" bỏ dấu đều là "gap": chỉ khớp "gấp" khi có dấu.
    assert detect("Mai mẹ gặp bác sĩ").signs == []
    assert detect("Mẹ chuyển gấp nhé").signs == ["urgency", "money"]


def test_reported_number_makes_it_red_even_without_signs():
    result = run("Số 0389111222 vừa gọi cho mẹ", known=[KnownIndicator("phone", "0389111222", 3)])
    assert result.risk == "red" and "3 gia đình" in result.answer


def test_emergency_symptoms():
    result = run("Bố bị méo miệng, nói khó", titles=Titles(parent="bố", child="con", child_name="Tài"))
    assert result.kind == "emergency" and result.risk == "red"
    assert result.answer.startswith("Bố gọi ngay 115") and "con Tài" in result.answer


@pytest.mark.parametrize(
    "text",
    [
        "Bố con ngã trong nhà tắm không dậy được",  # bộ thử của bản thi, D11-2
        "Bố con tự nhiên lịm đi gọi không dậy",  # D11-5
    ],
)
def test_emergency_phrasings_from_real_questions(text):
    assert run(text).kind == "emergency"


def test_expiry_question_is_not_a_scam():
    # "hết hạn" từng bị coi là dấu hiệu giục giã: câu hỏi thủ tục bị báo Đỏ nhầm.
    assert run("Thẻ bảo hiểm y tế của mẹ hết hạn thì làm sao").risk != "red"


def test_scammer_saying_cap_cuu_is_not_an_emergency():
    result = run("Con bà đang cấp cứu, bà chuyển tiền gấp")
    assert result.kind == "scam"


def test_photo_goes_to_child_without_ai():
    result = run(None, image=b"jpeg")
    assert result.risk == "yellow" and result.needs_review and "Đã gửi ảnh" in result.title


def test_unknown_question_is_never_called_safe():
    result = run("Thuốc này uống với sữa được không con")
    assert result.risk == "yellow" and result.needs_review and result.kind == "other"


def test_time_question_is_green():
    result = run("Hôm nay là ngày bao nhiêu")
    assert result.risk == "green" and result.needs_review is False and result.answer.startswith("Hôm nay là")


def test_titles_follow_the_family():
    result = run(RED_SCAMS[0], titles=Titles(parent="ông", child="cháu", child_name="Minh"))
    assert "Ông đừng làm theo" in result.answer and "cháu Minh" in result.answer
    assert "Gọi điện cho cháu" in result.actions


def test_money_is_named_first_in_the_answer():
    result = run("Không được nói với ai, chuyển tiền ngay hôm nay")
    assert result.answer.startswith("Tin này đòi chuyển tiền và dặn giữ bí mật")


def test_notes_need_the_distinctive_words():
    from src.services.notes import score

    note = "Thuốc huyết áp uống lúc nào"
    assert score("Con ơi thuốc huyết áp mẹ uống mấy giờ", note) >= 0.65
    assert score("Thuốc tiểu đường uống lúc nào", note) == 0
    assert score("Mật khẩu điện thoại là gì", "Mật khẩu wifi nhà mình là gì") == 0
    assert score("Huyết áp bao nhiêu là cao", note) < 0.65

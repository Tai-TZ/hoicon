from src.core.phone import normalize_phone
from src.services.analysis.guardrails import (
    CALL_115,
    HOLD_MONEY,
    LOW_CONFIDENCE,
    guard_model_output,
    risk_floor,
    sanitize,
)
from src.services.analysis.indicators import Indicator, classify, extract
from src.services.analysis.result import Analysis
from src.services.analysis.rules import KnownIndicator
from src.services.analysis.signals import detect


def test_normalize_phone():
    assert normalize_phone("0912 345 678") == "0912345678"
    assert normalize_phone("+84 912.345.678") == "0912345678"
    assert normalize_phone("84912345678") == "0912345678"
    assert normalize_phone("024 3825 1234") == "02438251234"
    assert normalize_phone("12345") is None
    assert normalize_phone("113") is None


def test_extract_indicators():
    text = "Gọi 0389-111-222 hoặc +84 912 345 678, STK: 1903 5555 6666, vào https://www.Vcb-XacThuc.top/login?id=1."
    assert extract(text) == [
        Indicator("bank_account", "190355556666"),
        Indicator("phone", "0389111222"),
        Indicator("phone", "0912345678"),
        Indicator("url", "vcb-xacthuc.top"),
    ]


def test_amounts_are_not_phone_numbers():
    assert extract("Chuyển 50.000.000 đồng, mã đơn 123456") == []


def test_classify_lookup_input():
    assert classify("vcb-xacthuc.top/abc") == Indicator("url", "vcb-xacthuc.top")
    assert classify("0912345678") == Indicator("phone", "0912345678")
    assert classify("1903 5555 6666") == Indicator("bank_account", "190355556666")
    assert classify("???") is None


SAFE = Analysis(kind="other", risk="green", confidence=0.9, title="An toàn", answer="Không sao đâu mẹ.")
RULES_RED = Analysis(
    kind="scam", risk="red", confidence=0.8, title="Tin này có dấu hiệu lừa đảo", answer="Đừng làm theo."
)


def test_floor_from_signals_and_reports():
    assert risk_floor(detect("chuyển tiền ngay hôm nay"), []) == "red"
    assert risk_floor(detect("đọc mã OTP"), []) == "yellow"
    assert risk_floor(detect("hôm nay trời đẹp"), []) == "green"
    assert risk_floor(detect("số này gọi"), [KnownIndicator("phone", "0389111222", 1)]) == "red"


def test_model_cannot_lower_risk_below_floor():
    guarded = guard_model_output(SAFE, RULES_RED, detect("chuyển tiền ngay hôm nay, giữ bí mật"), [])
    assert guarded.risk == "red" and guarded.title == RULES_RED.title and guarded.needs_review


def test_model_may_raise_risk_and_keep_its_words():
    yellow = SAFE.model_copy(update={"risk": "yellow", "title": "Cần hỏi thêm"})
    assert guard_model_output(yellow, RULES_RED, detect("hôm nay trời đẹp"), []) == yellow


def test_emergency_is_always_red():
    model = SAFE.model_copy(update={"kind": "emergency", "risk": "yellow"})
    assert guard_model_output(model, RULES_RED, detect("đau ngực"), []).risk == "red"


RULES_EMERGENCY = Analysis(
    kind="emergency",
    risk="red",
    confidence=0.7,
    title="Gọi cấp cứu 115 ngay",
    answer="Mẹ gọi ngay 115.",
    alert_summary="Mẹ báo có dấu hiệu cấp cứu.",
)


def test_scam_is_never_green():
    model = SAFE.model_copy(update={"kind": "scam"})
    guarded = guard_model_output(model, RULES_RED, detect("hôm nay trời đẹp"), [])
    assert guarded.risk == "yellow" and guarded.needs_review


def test_yellow_scam_goes_to_child():
    model = SAFE.model_copy(update={"kind": "scam", "risk": "yellow", "alert_summary": "Mẹ nhận tin lạ."})
    guarded = guard_model_output(model, RULES_RED, detect("hôm nay trời đẹp"), [])
    assert guarded.risk == "yellow" and guarded.needs_review and guarded.alert_summary == "Mẹ nhận tin lạ."


def test_other_yellow_stays_in_child_feed_without_alert():
    """Giấy tờ có tiền phải nộp, đơn thuốc chưa rõ, sức khoẻ nhẹ: Vàng nhưng không đẩy thông báo."""
    model = SAFE.model_copy(update={"kind": "document", "risk": "yellow"})
    assert guard_model_output(model, RULES_RED, detect("giấy báo nộp học phí"), []) == model


def test_emergency_words_reach_child_when_model_disagrees():
    model = SAFE.model_copy(update={"risk": "yellow", "title": "Mẹ nghỉ ngơi nhé", "actions": ["Nghỉ ngơi"]})
    guarded = guard_model_output(model, RULES_EMERGENCY, detect("mẹ đau ngực quá"), [])
    assert guarded.risk == "yellow" and guarded.needs_review
    assert guarded.title == "Mẹ nghỉ ngơi nhé" and guarded.actions == [CALL_115, "Nghỉ ngơi"]
    assert guarded.alert_summary == RULES_EMERGENCY.alert_summary


def test_emergency_words_raise_a_green_answer_to_yellow():
    guarded = guard_model_output(SAFE, RULES_EMERGENCY, detect("thuốc này có gây khó thở không"), [])
    assert guarded.risk == "yellow" and guarded.needs_review and guarded.actions[0] == CALL_115


def test_unsure_model_on_money_goes_to_child():
    unsure = SAFE.model_copy(update={"confidence": LOW_CONFIDENCE - 0.1})
    found = detect("họ dặn không được nói với ai")
    assert found.signs and risk_floor(found, []) == "green"
    guarded = guard_model_output(unsure, RULES_RED, found, [])
    assert guarded.risk == "yellow" and guarded.needs_review and guarded.actions[0] == HOLD_MONEY


def test_sure_model_on_money_keeps_its_answer():
    assert guard_model_output(SAFE, RULES_RED, detect("họ dặn không được nói với ai"), []) == SAFE


def test_unsure_model_without_money_keeps_its_answer():
    unsure = SAFE.model_copy(update={"confidence": 0.3})
    assert guard_model_output(unsure, RULES_RED, detect("hôm nay trời đẹp"), []) == unsure


def test_sanitize_strips_links_and_unknown_numbers():
    dirty = SAFE.model_copy(
        update={
            "answer": "Gọi 0911222333 hoặc vào www.evn-pay.com, hoặc gọi con 0912345678 hay 115.",
            "actions": ["Vào https://x.vn ngay", "   ", "Gọi 113"],
        }
    )
    clean = sanitize(dirty, {"0912345678"})
    assert "0911222333" not in clean.answer and "evn-pay" not in clean.answer
    assert "0912345678" in clean.answer and "115" in clean.answer
    assert clean.actions == ["Vào đường link ngay", "Gọi 113"]

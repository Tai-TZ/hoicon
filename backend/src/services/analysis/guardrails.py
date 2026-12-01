"""Luật an toàn chạy SAU model, bằng code, không tuỳ model.

Lỗi nguy hiểm nhất là tin lừa đảo bị xếp "an toàn". Vì vậy model không được hạ mức rủi ro thấp hơn mức
mà dấu hiệu trong chữ cho thấy, và câu trả lời không được chứa đường link hay số điện thoại lạ.

Khi nào báo người con (asking.py gửi cảnh báo khi risk là "red" hoặc needs_review là true):
- Đỏ: luôn báo.
- Lừa đảo: không bao giờ là Xanh; Vàng lừa đảo cũng báo, vì model đã khuyên bố mẹ "hỏi con trước".
- Có từ cấp cứu trong lời bố mẹ (đau ngực, khó thở…) mà model không xếp cấp cứu: vẫn báo, và thêm việc
  "Gọi 115 nếu thấy nặng". Không ép Đỏ, vì câu như "thuốc này có gây khó thở không" cũng chứa từ đó.
- Model tự nhận chưa chắc (confidence dưới LOW_CONFIDENCE) mà chuyện có dính dấu hiệu lừa đảo: báo, và thêm
  việc "Chưa chuyển tiền vội".
- Vàng khác (giấy tờ có tiền phải nộp, đơn thuốc chưa rõ, sức khoẻ nhẹ) KHÔNG đẩy thông báo, để người con không
  bị báo quá nhiều rồi bỏ qua cả cảnh báo thật; các câu đó vẫn nằm trong mục cần xem của app người con.
"""

import re

from src.core.phone import EMERGENCY_NUMBERS, normalize_phone
from src.services.analysis.indicators import PHONE_PATTERN, URL_PATTERN
from src.services.analysis.result import RISK_ORDER, Analysis
from src.services.analysis.rules import MAX_ACTIONS, KnownIndicator
from src.services.analysis.signals import SignalReport

LOW_CONFIDENCE = 0.6
CALL_115 = "Gọi 115 nếu thấy nặng"
HOLD_MONEY = "Chưa chuyển tiền vội"


def risk_floor(found: SignalReport, known: list[KnownIndicator]) -> str:
    if any(k.reports > 0 for k in known) or found.strong_scam:
        return "red"
    if found.risky_request:
        return "yellow"
    return "green"


def guard_model_output(model: Analysis, rules: Analysis, found: SignalReport, known: list[KnownIndicator]) -> Analysis:
    """`rules` là kết quả của bộ luật cho cùng câu hỏi, dùng thay lời model khi phải nâng mức rủi ro."""
    result = model
    if result.kind == "emergency" and result.risk != "red":
        result = result.model_copy(update={"risk": "red"})
    floor = risk_floor(found, known)
    if RISK_ORDER[floor] > RISK_ORDER[result.risk]:
        # Nâng mức rủi ro mà giữ lời model thì lời và màu sẽ vênh nhau ("an toàn" trên nền đỏ), nên dùng lời bộ luật.
        return rules.model_copy(update={"needs_review": True})
    if result.kind == "scam":
        result = _to_child(result, rules)
    if found.emergency and result.kind != "emergency":
        result = _to_child(result, rules, CALL_115)
    about_money = result.kind == "scam" or bool(found.signs or found.scenarios)
    if result.confidence < LOW_CONFIDENCE and about_money:
        result = _to_child(result, rules, HOLD_MONEY)
    return result


def _to_child(result: Analysis, rules: Analysis, action: str | None = None) -> Analysis:
    """Ít nhất Vàng, chuyển cho người con xem, và đưa `action` lên đầu danh sách việc cần làm."""
    actions = [action, *result.actions] if action else result.actions
    return result.model_copy(
        update={
            "risk": "yellow" if result.risk == "green" else result.risk,
            "needs_review": True,
            "actions": list(dict.fromkeys(actions))[:MAX_ACTIONS],
            # Lời báo cho người con không được trống; model quên viết thì dùng câu của bộ luật.
            "alert_summary": result.alert_summary or rules.alert_summary,
        }
    )


def sanitize_text(text: str, allowed_phones: set[str]) -> str:
    text = URL_PATTERN.sub("đường link", text)

    def phone(match: re.Match[str]) -> str:
        normalized = normalize_phone(match.group(0))
        return match.group(0) if normalized is None or normalized in allowed_phones else "số lạ"

    return PHONE_PATTERN.sub(phone, text)


def sanitize(analysis: Analysis, allowed_phones: set[str]) -> Analysis:
    allowed = allowed_phones | EMERGENCY_NUMBERS
    clean = lambda text: sanitize_text(text, allowed)  # noqa: E731
    return analysis.model_copy(
        update={
            "title": clean(analysis.title)[:200],
            "answer": clean(analysis.answer)[:1500],
            "actions": [clean(action)[:80] for action in analysis.actions if action.strip()][:4],
            "alert_summary": clean(analysis.alert_summary)[:500],
        }
    )

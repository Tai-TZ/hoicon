"""Luật an toàn chạy SAU model, bằng code, không tuỳ model.

Lỗi nguy hiểm nhất là tin lừa đảo bị xếp "an toàn". Vì vậy model không được hạ mức rủi ro thấp hơn mức
mà dấu hiệu trong chữ cho thấy, và câu trả lời không được chứa đường link hay số điện thoại lạ.
"""

import re

from src.core.phone import EMERGENCY_NUMBERS, normalize_phone
from src.services.analysis.indicators import PHONE_PATTERN, URL_PATTERN
from src.services.analysis.result import RISK_ORDER, Analysis
from src.services.analysis.rules import KnownIndicator
from src.services.analysis.signals import SignalReport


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
        result = rules.model_copy(update={"needs_review": True})
    return result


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

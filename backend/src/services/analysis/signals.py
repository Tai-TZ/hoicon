"""Tìm dấu hiệu lừa đảo, kịch bản quen thuộc, dấu hiệu cấp cứu và câu hỏi giờ giấc trong một đoạn chữ."""

from dataclasses import dataclass, field

from src.knowledge.scams import EMERGENCY_TERMS, SCENARIOS, SIGN_BY_KEY, SIGNS, TIME_QUESTIONS
from src.services.analysis.text import Matcher, Text, any_match

_SIGN_MATCHERS = {sign.key: tuple(Matcher.compile(p) for p in sign.patterns) for sign in SIGNS}
_SCENARIO_MATCHERS = {
    scenario.key: tuple(tuple(Matcher.compile(word) for word in group) for group in scenario.groups)
    for scenario in SCENARIOS
}
_EMERGENCY = tuple(Matcher.compile(term) for term in EMERGENCY_TERMS)
_TIME = tuple(Matcher.compile(term) for term in TIME_QUESTIONS)


@dataclass(frozen=True)
class SignalReport:
    signs: list[str] = field(default_factory=list)  # khoá trong SIGNS, theo thứ tự khai báo
    scenarios: list[str] = field(default_factory=list)
    emergency: bool = False
    asks_time: bool = False

    @property
    def risky_request(self) -> bool:
        """Có đòi chuyển tiền, OTP, bấm link hay cài app."""
        return any(SIGN_BY_KEY[key].risky_request for key in self.signs)

    @property
    def strong_scam(self) -> bool:
        """Từ hai dấu hiệu trở lên, hoặc một dấu hiệu trong một kịch bản quen thuộc."""
        return len(self.signs) >= 2 or (bool(self.signs) and bool(self.scenarios))

    @property
    def labels(self) -> list[str]:
        return [SIGN_BY_KEY[key].label for key in self.signs]


def detect(raw: str | None) -> SignalReport:
    if not raw or not raw.strip():
        return SignalReport()
    text = Text.of(raw)
    return SignalReport(
        signs=[key for key, matchers in _SIGN_MATCHERS.items() if any_match(matchers, text)],
        scenarios=[
            key
            for key, groups in _SCENARIO_MATCHERS.items()
            if groups and all(any_match(group, text) for group in groups)
        ],
        emergency=any_match(_EMERGENCY, text),
        asks_time=any_match(_TIME, text),
    )

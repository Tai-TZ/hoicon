"""Bộ phân tích bằng luật: chạy trong server, không gọi dịch vụ AI nào, kết quả giải thích được.

Thứ tự ưu tiên: số/đường link đã bị cộng đồng báo hoặc dấu hiệu lừa đảo rõ -> Đỏ; dấu hiệu cấp cứu -> Đỏ;
một dấu hiệu nghi ngờ -> Vàng và nhờ người nhà xem; ảnh hoặc câu chưa hiểu -> Vàng, chuyển cho người nhà;
câu hỏi giờ giấc -> trả lời luôn. Bộ luật không bao giờ trả "an toàn" cho thứ nó không hiểu.
"""

from dataclasses import dataclass, field
from datetime import datetime

from src.core.clock import VIETNAM, now_vietnam_text, utcnow
from src.core.lunar import to_lunar
from src.knowledge.scams import SCENARIO_BY_KEY, SIGN_BY_KEY
from src.services.analysis.impostor import Impostor
from src.services.analysis.result import Analysis
from src.services.analysis.signals import SignalReport
from src.services.titles import Titles

INDICATOR_NAMES = {"phone": "Số điện thoại", "url": "Đường link", "bank_account": "Số tài khoản"}
# Thứ tự việc cần làm: việc ngăn mất tiền đọc trước.
ACTION_ORDER = ("money", "impostor", "credentials", "link_install", "channel_switch", "secrecy")
MAX_ACTIONS = 4


@dataclass(frozen=True)
class KnownIndicator:
    kind: str
    value: str
    reports: int


@dataclass(frozen=True)
class AnalysisInput:
    text: str | None
    image: bytes | None
    titles: Titles = field(default_factory=Titles)
    # Chữ máy bố mẹ tự đọc trong ảnh (OCR ngay trên máy, có thể sai chữ, mất dấu). Chỉ có khi gửi ảnh.
    image_text: str | None = None
    # (câu hỏi trước, câu trả lời trước) trong cùng cuộc trò chuyện, cũ trước.
    history: list[tuple[str | None, str]] = field(default_factory=list)
    family_phones: frozenset[str] = frozenset()
    now: datetime = field(default_factory=utcnow)
    # Cài đặt gia đình: câu không trả lời được thì chuyển cho người con (mặc định) hay chỉ khuyên gọi điện.
    forward_unanswered: bool = True
    # Thông tin gia đình (danh bạ, hồ sơ, lịch hẹn) dạng dòng chữ, chỉ đưa cho LLM khi gia đình bật LLM.
    family_lines: tuple[str, ...] = ()

    @property
    def scan_text(self) -> str | None:
        """Câu hỏi và chữ trong ảnh: nơi tìm dấu hiệu lừa đảo, số điện thoại, đường link, số tài khoản."""
        return "\n".join(part for part in (self.text, self.image_text) if part) or None


def _snippet(text: str | None, limit: int = 120) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _actions(found: SignalReport, tail: list[str]) -> list[str]:
    actions = [SIGN_BY_KEY[key].action for key in ACTION_ORDER if key in found.signs and SIGN_BY_KEY[key].action]
    if found.scenarios and "Không chuyển tiền" not in actions:
        actions.insert(0, "Không chuyển tiền")
    return list(dict.fromkeys([*(a for a in actions if a), *tail]))[:MAX_ACTIONS]


# Thứ tự nêu lý do trong câu trả lời: dấu hiệu gây mất tiền nêu trước.
REASON_ORDER = ("impostor", "money", "credentials", "link_install", "secrecy", "urgency", "channel_switch")


def _reasons(found: SignalReport) -> str:
    phrases = [SIGN_BY_KEY[key].phrase for key in REASON_ORDER if key in found.signs][:2]
    return " và ".join(phrases)


def _impostor_reason(who: Impostor) -> str:
    if who.strange_phone:
        return f"Tin này xưng là {who.name} nhưng gửi từ số lạ, không phải số {who.name} đã lưu trong danh bạ."
    return f"Tin này xưng là {who.name} và báo đổi số. Hỏi Con chưa có số mới đó."


def _impostor_advice(who: Impostor, t: Titles) -> str:
    if who.saved_phone:
        return f"{t.Parent} bấm nút gọi bên dưới để gọi vào số {who.name} đã lưu, hỏi cho chắc nhé."
    return f"{t.Parent} gọi cho {who.name} bằng số quen để hỏi cho chắc nhé."


def _scam_red(
    inp: AnalysisInput, found: SignalReport, reported: list[KnownIndicator], who: Impostor | None = None
) -> Analysis:
    t = inp.titles
    if reported:
        first = max(reported, key=lambda k: k.reports)
        reason = f"{INDICATOR_NAMES[first.kind]} trong tin này đã bị {first.reports} gia đình báo là lừa đảo."
    elif who:
        others = [key for key in found.signs if key != "impostor"]
        reason = _impostor_reason(who) + (
            f" Tin còn {_reasons(SignalReport(signs=others))}, đó là cách kẻ lừa đảo hay làm." if others else ""
        )
    else:
        reason = f"Tin này {_reasons(found)}, đó là cách kẻ lừa đảo hay làm."
    advice = _impostor_advice(who, t) if who else SCENARIO_BY_KEY[found.scenarios[0]].advice if found.scenarios else ""
    answer = " ".join(
        part
        for part in (reason, advice, f"{t.Parent} đừng làm theo, gọi điện cho {t.real_child} để hỏi cho chắc nhé.")
        if part
    )
    scenario = f" ({SCENARIO_BY_KEY[found.scenarios[0]].title.lower()})" if found.scenarios else ""
    details = ", ".join(label.lower() for label in found.labels) or "số hoặc đường link đã bị báo lừa đảo"
    return Analysis(
        kind="scam",
        risk="red",
        confidence=0.9 if reported else 0.8,
        title="Tin này có dấu hiệu lừa đảo",
        answer=answer,
        actions=_actions(found, ["Không làm theo tin này", f"Gọi điện cho {t.child}"]),
        alert_summary=f"{t.Parent} nhận tin nghi lừa đảo{scenario}: {details}."
        + (f" Tin xưng là {who.name}." if who else ""),
    )


def _emergency(inp: AnalysisInput) -> Analysis:
    t = inp.titles
    return Analysis(
        kind="emergency",
        risk="red",
        confidence=0.7,
        title="Gọi cấp cứu 115 ngay",
        answer=(
            f"{t.Parent} gọi ngay 115, rồi gọi cho {t.real_child}. "
            f"Nếu có người ở gần, {t.parent} nhờ họ ở bên cạnh nhé."
        ),
        actions=["Gọi 115 ngay", f"Gọi cho {t.child}", "Nhờ người ở gần giúp"],
        alert_summary=f"{t.Parent} báo có dấu hiệu cấp cứu: “{_snippet(inp.text)}”.",
    )


def _suspicious(inp: AnalysisInput, found: SignalReport, who: Impostor | None = None) -> Analysis:
    t = inp.titles
    parts = []
    if who:
        parts += [_impostor_reason(who), _impostor_advice(who, t)]
    elif found.signs:
        parts.append(f"Tin này {_reasons(found)}.")
    if found.scenarios and not who:
        parts.append(SCENARIO_BY_KEY[found.scenarios[0]].advice)
    parts.append(f"{t.Parent} chưa làm theo vội, chờ {t.real_child} xem giúp nhé.")
    topic = ", ".join(label.lower() for label in found.labels) or SCENARIO_BY_KEY[found.scenarios[0]].title.lower()
    return Analysis(
        kind="scam",
        risk="yellow",
        confidence=0.5,
        title="Tin này cần hỏi lại cho chắc",
        answer=" ".join(parts),
        actions=_actions(found, [f"Chờ {t.child} xem giúp"]),
        alert_summary=f"{t.Parent} hỏi về một tin cần xem lại ({topic}): “{_snippet(inp.scan_text)}”.",
        needs_review=True,
    )


def _image_for_child(inp: AnalysisInput) -> Analysis:
    t = inp.titles
    if not inp.forward_unanswered:
        return Analysis(
            kind="other",
            risk="yellow",
            confidence=0.3,
            title="Hỏi Con chưa đọc được ảnh này",
            answer=(
                f"{t.Parent} gọi cho {t.real_child} để hỏi nhé. "
                f"Trong lúc chờ, {t.parent} đừng chuyển tiền hay bấm vào đường link nào."
            ),
            actions=[f"Gọi {t.child}", "Chưa chuyển tiền"],
        )
    return Analysis(
        kind="other",
        risk="yellow",
        confidence=0.3,
        title=f"Đã gửi ảnh cho {t.child} xem giúp",
        answer=(
            f"Ảnh này cần người nhà xem. Hỏi Con đã gửi cho {t.real_child} rồi, {t.parent} chờ trả lời nhé. "
            f"Trong lúc chờ, {t.parent} đừng chuyển tiền hay bấm vào đường link nào."
        ),
        actions=[f"Chờ {t.child} trả lời", "Chưa chuyển tiền", f"Gọi {t.child} nếu gấp"],
        alert_summary=f"{t.Parent} gửi một ảnh, nhờ {t.child} xem giúp."
        + (f" {t.Parent} hỏi: “{_snippet(inp.text)}”." if inp.text else "")
        + (f" Chữ trong ảnh: “{_snippet(inp.image_text)}”." if inp.image_text else ""),
        needs_review=True,
    )


def _time(inp: AnalysisInput) -> Analysis:
    local = inp.now.astimezone(VIETNAM)
    return Analysis(
        kind="other",
        risk="green",
        confidence=0.95,
        title=f"Bây giờ là {local:%H:%M}",
        answer=f"Hôm nay là {now_vietnam_text(inp.now)}, {to_lunar(local.date())}.",
    )


def _for_child(inp: AnalysisInput) -> Analysis:
    t = inp.titles
    if not inp.forward_unanswered:
        return Analysis(
            kind="other",
            risk="yellow",
            confidence=0.2,
            title="Hỏi Con chưa trả lời được",
            answer=f"Câu này Hỏi Con chưa trả lời được. {t.Parent} gọi điện cho {t.real_child} để hỏi nhé.",
            actions=[f"Gọi {t.child}"],
        )
    return Analysis(
        kind="other",
        risk="yellow",
        confidence=0.2,
        title=f"Đã gửi câu hỏi cho {t.child}",
        answer=f"Câu này Hỏi Con chưa trả lời được. Hỏi Con đã gửi cho {t.real_child} rồi, {t.parent} chờ trả lời nhé.",
        actions=[f"Chờ {t.child} trả lời", f"Gọi {t.child} nếu gấp"],
        alert_summary=f"{t.Parent} hỏi: “{_snippet(inp.text)}”.",
        needs_review=True,
    )


def analyze_with_rules(
    inp: AnalysisInput, found: SignalReport, known: list[KnownIndicator], who: Impostor | None = None
) -> Analysis:
    """`who`: tin xưng tên người quen mà số lạ (src/services/analysis/impostor.py)."""
    reported = [k for k in known if k.reports > 0]
    if reported or found.strong_scam:
        return _scam_red(inp, found, reported, who)
    if found.emergency:
        return _emergency(inp)
    if found.signs or found.scenarios:
        return _suspicious(inp, found, who)
    if inp.image:
        return _image_for_child(inp)
    if found.asks_time:
        return _time(inp)
    return _for_child(inp)

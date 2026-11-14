"""Ghép các bước phân tích: dấu hiệu -> tra kho cộng đồng -> bộ luật hoặc LLM -> luật an toàn -> làm sạch câu chữ."""

import logging
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from src.services import scams
from src.services.analysis.guardrails import guard_model_output, sanitize
from src.services.analysis.indicators import Indicator, extract
from src.services.analysis.llm_analyzer import LlmAnalyzer
from src.services.analysis.result import Analysis
from src.services.analysis.rules import AnalysisInput, analyze_with_rules
from src.services.analysis.signals import detect

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Outcome:
    analysis: Analysis
    signals: list[str]
    analyzer: str
    indicators: list[Indicator]


class AnalysisService:
    def __init__(self, llm: LlmAnalyzer | None = None) -> None:
        self.llm = llm

    async def analyze(self, session: AsyncSession, inp: AnalysisInput) -> Outcome:
        found = detect(inp.text)
        indicators = extract(inp.text)
        known = await scams.lookup(session, indicators)
        rules = analyze_with_rules(inp, found, known)
        analysis, analyzer = rules, "rules"
        if self.llm is not None:
            try:
                model = await self.llm.analyze(inp, known)
                analysis, analyzer = guard_model_output(model, rules, found, known), "llm"
            except Exception:
                # Model lỗi hay quá tải thì bố mẹ vẫn nhận được câu trả lời từ bộ luật, không phải màn hình lỗi.
                logger.exception("LLM lỗi, dùng bộ luật thay thế")
        # Số có sẵn trong câu hỏi (số của kẻ gọi đến) được nhắc lại; số do model tự nghĩ ra thì không.
        allowed = set(inp.family_phones) | {i.value for i in indicators if i.kind == "phone"}
        return Outcome(sanitize(analysis, allowed), found.labels, analyzer, indicators)

"""Chế độ ANALYZER=llm: một lần gọi model có cấu trúc đầu ra, kèm phân việc nhẹ/nặng và model dự phòng.

Kết quả của model luôn đi qua src/services/analysis/guardrails.py trước khi tới người dùng.
"""

import asyncio
import base64
import logging

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.runnables import Runnable

from src.core.clock import now_vietnam_text
from src.core.config import Settings, provider_for
from src.knowledge.prompts import ASK_PROMPT
from src.services.analysis.result import Analysis
from src.services.analysis.rules import INDICATOR_NAMES, AnalysisInput, KnownIndicator
from src.services.llm import get_llm

logger = logging.getLogger(__name__)


class RacingAnalyzer:
    """Gọi model chính; sau `stagger` giây chưa xong (hoặc lỗi) thì gọi thêm model kế tiếp, lấy câu trả lời đầu tiên."""

    def __init__(self, models: list[Runnable], stagger: float) -> None:
        self.models = models
        self.stagger = stagger

    async def ainvoke(self, messages: list) -> Analysis:
        pending: set[asyncio.Task] = set()
        next_index = 0
        last_error: BaseException = RuntimeError("Không có model nào")
        try:
            while True:
                if next_index < len(self.models):
                    pending.add(asyncio.create_task(self.models[next_index].ainvoke(messages)))
                    next_index += 1
                elif not pending:
                    raise last_error
                more_models = next_index < len(self.models)
                done, pending = await asyncio.wait(
                    pending, timeout=self.stagger if more_models else None, return_when=asyncio.FIRST_COMPLETED
                )
                for task in done:
                    error = task.exception()
                    if error is None:
                        return task.result()
                    last_error = error
                    logger.warning("Một model lỗi, thử model khác: %s", str(error)[:200])
        finally:
            for task in pending:
                task.cancel()


class RoutedAnalyzer:
    """Câu có ảnh hoặc câu chữ dài là việc nặng (model mạnh); câu chữ ngắn là việc nhẹ (model nhanh, rẻ)."""

    def __init__(self, light: Runnable | None, heavy: Runnable, heavy_text_chars: int) -> None:
        self.light = light
        self.heavy = heavy
        self.heavy_text_chars = heavy_text_chars

    def is_heavy(self, messages: list) -> bool:
        content = messages[-1].content if messages else ""
        parts = content if isinstance(content, list) else [{"type": "text", "text": content}]
        if any(part.get("type") == "image_url" for part in parts):
            return True
        # Chỉ tính lời người dùng, bỏ phần ngày giờ và lịch sử hội thoại.
        question = next((p["text"] for p in reversed(parts) if p.get("type") == "text" and " nói: " in p["text"]), "")
        return len(question) > self.heavy_text_chars

    async def ainvoke(self, messages: list) -> Analysis:
        heavy = self.light is None or self.is_heavy(messages)
        logger.info("Phân việc: %s", "nặng" if heavy else "nhẹ")
        return await (self.heavy if heavy else self.light).ainvoke(messages)


def structured(llm: BaseChatModel, model: str) -> Runnable:
    """Ép model trả về đúng khuôn Analysis."""
    if provider_for(model) == "anthropic":
        # Các model Claude mới từ chối kiểu ép gọi tool (cách mặc định của LangChain), nên dùng structured outputs gốc.
        return llm.with_structured_output(Analysis, method="json_schema")
    return llm.with_structured_output(Analysis)


def build_messages(inp: AnalysisInput, known: list[KnownIndicator], notes: list | None = None) -> list:
    t = inp.titles
    parts: list[dict] = [{"type": "text", "text": f"Bây giờ là {now_vietnam_text(inp.now)} (giờ Việt Nam)."}]
    if inp.history:
        lines = [f"- {t.parent} hỏi: {q or '(gửi một ảnh)'} -> trả lời: {a}" for q, a in inp.history]
        parts.append({"type": "text", "text": "Các câu hỏi trước trong cùng cuộc trò chuyện:\n" + "\n".join(lines)})
    reported = [k for k in known if k.reports > 0]
    if reported:
        lines = [f"- {INDICATOR_NAMES[k.kind]} {k.value}: {k.reports} gia đình đã báo lừa đảo" for k in reported]
        parts.append({"type": "text", "text": "Dữ liệu cộng đồng Hỏi Con:\n" + "\n".join(lines)})
    if inp.family_lines:
        parts.append({"type": "text", "text": "THÔNG TIN GIA ĐÌNH (người nhà tự ghi):\n" + "\n".join(inp.family_lines)})
    if notes:
        lines = [f"- Hỏi: {n.question} -> {t.child} dặn: {n.answer}" for n in notes]
        parts.append({"type": "text", "text": f"LỜI {t.child.upper()} DẶN (người nhà tự viết):\n" + "\n".join(lines)})
    if inp.text:
        parts.append({"type": "text", "text": f"{t.Parent} nói: {inp.text}"})
    if inp.image:
        parts.append({"type": "text", "text": f"{t.Parent} gửi ảnh này, hãy xem giúp:"})
        if inp.image_text:
            parts.append(
                {"type": "text", "text": f"Chữ máy đọc được trong ảnh (có thể sai chữ, mất dấu):\n{inp.image_text}"}
            )
        b64 = base64.b64encode(inp.image).decode()
        parts.append({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}})
    return [SystemMessage(ASK_PROMPT.format(parent=t.parent, me=t.child)), HumanMessage(content=parts)]


class LlmAnalyzer:
    def __init__(self, runnable: Runnable) -> None:
        self.runnable = runnable

    async def analyze(self, inp: AnalysisInput, known: list[KnownIndicator], notes: list | None = None) -> Analysis:
        result = await self.runnable.ainvoke(build_messages(inp, known, notes))
        return result if isinstance(result, Analysis) else Analysis.model_validate(result)


def _race(settings: Settings, first: str) -> RacingAnalyzer:
    """Model `first` làm chính, các model còn lại xếp sau làm dự phòng."""
    names = [first, *(m for m in [settings.llm_model, *settings.fallback_models] if m != first)]
    models = [structured(get_llm(settings, name), name) for name in dict.fromkeys(names)]
    return RacingAnalyzer(models, settings.llm_stagger_seconds)


def build_llm_analyzer(settings: Settings) -> LlmAnalyzer:
    light = _race(settings, settings.light_model) if settings.light_model else None
    heavy = _race(settings, settings.llm_model)
    return LlmAnalyzer(RoutedAnalyzer(light, heavy, settings.llm_heavy_text_chars))

"""Chế độ LLM (tuỳ chọn): model dự phòng, phân việc nhẹ/nặng, prompt. Dùng model giả, không gọi API thật."""

import asyncio

import pytest
from langchain_core.runnables import RunnableLambda

from src.knowledge.prompts import ASK_PROMPT
from src.services.analysis.llm_analyzer import RacingAnalyzer, RoutedAnalyzer, build_messages, structured
from src.services.analysis.result import Analysis
from src.services.analysis.rules import AnalysisInput, KnownIndicator
from src.services.titles import Titles

SAFE = Analysis(kind="other", risk="green", confidence=0.9, title="Không sao", answer="Bình thường mẹ nhé.")


async def test_racing_uses_next_model_when_first_hangs_or_fails():
    async def hang(_):
        await asyncio.sleep(30)

    def boom(_):
        raise RuntimeError("503")

    racer = RacingAnalyzer([RunnableLambda(hang), RunnableLambda(boom), RunnableLambda(lambda _: SAFE)], stagger=0.01)
    assert await racer.ainvoke([]) == SAFE


async def test_racing_raises_when_all_models_fail():
    def boom(_):
        raise RuntimeError("503")

    with pytest.raises(RuntimeError):
        await RacingAnalyzer([RunnableLambda(boom), RunnableLambda(boom)], stagger=0.01).ainvoke([])


async def test_router_sends_short_text_to_light_and_images_to_heavy():
    used: list = []
    light = RunnableLambda(lambda _: used.append("light") or SAFE)
    heavy = RunnableLambda(lambda _: used.append("heavy") or SAFE)
    router = RoutedAnalyzer(light, heavy, heavy_text_chars=50)

    await router.ainvoke(build_messages(AnalysisInput("Hôm nay thứ mấy", None), []))
    await router.ainvoke(build_messages(AnalysisInput(None, b"jpeg"), []))
    await router.ainvoke(build_messages(AnalysisInput("Có người gọi " * 20, None), []))
    assert used == ["light", "heavy", "heavy"]


def test_messages_carry_titles_history_and_community_reports():
    inp = AnalysisInput(
        "Số này gọi bảo chuyển tiền",
        None,
        titles=Titles(parent="bà", child="cháu"),
        history=[("Câu trước", "Trả lời trước")],
    )
    system, human = build_messages(inp, [KnownIndicator("phone", "0389111222", 2)])
    assert 'gọi người dùng là "bà"' in system.content and 'xưng "cháu"' in system.content
    text = str(human.content)
    assert "Câu trước" in text and "0389111222: 2 gia đình" in text and "Bà nói:" in text


def test_prompt_is_built_from_shared_knowledge():
    assert "Mạo danh công an" in ASK_PROMPT and "Giục làm ngay" in ASK_PROMPT
    ASK_PROMPT.format(parent="mẹ", me="con")


def test_claude_models_use_native_structured_output():
    from langchain_anthropic import ChatAnthropic

    llm = ChatAnthropic(model="claude-haiku-5-5", api_key="test-key")
    seen = {}
    original = ChatAnthropic.with_structured_output

    def spy(self, schema, **kwargs):
        seen.update(kwargs)
        return original(self, schema, **kwargs)

    ChatAnthropic.with_structured_output = spy
    try:
        structured(llm, "claude-haiku-5-5")
    finally:
        ChatAnthropic.with_structured_output = original
    assert seen == {"method": "json_schema"}

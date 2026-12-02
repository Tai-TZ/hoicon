"""Ghép các bước phân tích: dấu hiệu -> tra kho cộng đồng -> bộ luật hoặc LLM -> luật an toàn -> làm sạch câu chữ."""

import logging
from dataclasses import dataclass, replace

from sqlalchemy.ext.asyncio import AsyncSession

from src.core.phone import normalize_phone
from src.db.models import FamilyNote
from src.knowledge.scams import SIGNS
from src.services import notes as family_notes
from src.services import scams
from src.services.analysis import impostor
from src.services.analysis.guardrails import guard_model_output, sanitize
from src.services.analysis.indicators import PHONE_PATTERN, Indicator, extract
from src.services.analysis.llm_analyzer import LlmAnalyzer
from src.services.analysis.result import Analysis
from src.services.analysis.rules import AnalysisInput, analyze_with_rules
from src.services.analysis.signals import detect
from src.services.family_info import CallTarget, FamilyContext, answer_from_family

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Outcome:
    analysis: Analysis
    signals: list[str]
    analyzer: str  # rules | llm | note | family
    indicators: list[Indicator]
    note: FamilyNote | None = None
    call: CallTarget | None = None


class AnalysisService:
    def __init__(self, llm: LlmAnalyzer | None = None) -> None:
        self.llm = llm

    async def analyze(
        self,
        session: AsyncSession,
        inp: AnalysisInput,
        notes: list[FamilyNote] | None = None,
        family: FamilyContext | None = None,
    ) -> Outcome:
        notes = notes or []
        found = detect(inp.scan_text)
        if inp.image_text:
            # Cấp cứu chỉ tính theo lời bố mẹ: ảnh giấy khám có chữ "khoa cấp cứu" không được bảo bố mẹ gọi 115.
            found = replace(found, emergency=detect(inp.text).emergency)
        who = self._impostor(inp, family)
        if who:
            order = [sign.key for sign in SIGNS]
            found = replace(found, signs=sorted({*found.signs, "impostor"}, key=order.index))
        # Số, đường link, tài khoản trong ảnh cũng được tra kho lừa đảo cộng đồng.
        indicators = extract(inp.scan_text)
        known = await scams.lookup(session, indicators)
        # Thông tin gia đình chỉ dùng cho câu không có dấu hiệu lừa đảo nào, kể cả dấu hiệu nhẹ:
        # "bác sĩ Hùng bảo chuyển tiền" không được nhận câu "số của bác sĩ Hùng là…".
        any_sign = found.signs or found.scenarios or found.emergency or any(k.reports > 0 for k in known)
        if family and not any_sign and not inp.image:
            if reply := answer_from_family(inp.text, family, inp.titles, inp.now):
                return Outcome(reply.analysis, [], "family", indicators, call=reply.call)
        # An toàn trước: lừa đảo rõ, số đã bị báo, dấu hiệu cấp cứu thì không trả bằng lời dặn. Một dấu hiệu nhẹ
        # ("mật khẩu wifi") vẫn được trả bằng lời dặn: đó là chỉ dẫn của chính người con.
        risky = found.strong_scam or found.emergency or any(k.reports > 0 for k in known)
        # Có ảnh thì bố mẹ đang hỏi về ảnh đó; lời dặn chung chung có thể sai với ảnh, nên để trợ lý hoặc người con xem.
        if not risky and not inp.image and (match := family_notes.best_match(inp.text, notes)):
            return Outcome(family_notes.note_answer(match.note, inp.titles), [], "note", indicators, match.note)

        rules = analyze_with_rules(inp, found, known, who)
        analysis, analyzer = rules, "rules"
        if self.llm is not None:
            try:
                model = await self.llm.analyze(inp, known, family_notes.related(inp.text, notes))
                analysis, analyzer = guard_model_output(model, rules, found, known), "llm"
            except Exception:
                # Model lỗi hay quá tải thì bố mẹ vẫn nhận được câu trả lời từ bộ luật, không phải màn hình lỗi.
                logger.exception("LLM lỗi, dùng bộ luật thay thế")
        # Được nhắc lại: số của người nhà, số có sẵn trong câu hỏi, số người con ghi trong lời dặn (bác sĩ quen…).
        # Số do model tự nghĩ ra thì bị thay bằng "số lạ".
        note_phones = {
            phone
            for note in notes
            for m in PHONE_PATTERN.finditer(note.answer)
            if (phone := normalize_phone(m.group(0)))
        }
        allowed = set(inp.family_phones) | {i.value for i in indicators if i.kind == "phone"} | note_phones
        # Xưng người quen mà số lạ: nút gọi to là số người con đã lưu, không phải số trong tin.
        call = CallTarget(who.name, who.saved_phone) if who and who.saved_phone else None
        return Outcome(sanitize(analysis, allowed), found.labels, analyzer, indicators, call=call)

    @staticmethod
    def _impostor(inp: AnalysisInput, family: FamilyContext | None) -> impostor.Impostor | None:
        if family is None:
            return None
        people = [impostor.Person(c.name, c.phone) for c in family.contacts] + [
            impostor.Person(m.display_name, m.phone)
            for m in family.members
            if m.role == "child" and m.id != family.asker.id
        ]
        return impostor.find(inp.scan_text, people, inp.family_phones)

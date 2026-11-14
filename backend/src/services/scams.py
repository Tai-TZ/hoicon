"""Kho lừa đảo cộng đồng: tin lừa đảo các gia đình gửi lên và các số, đường link, tài khoản xuất hiện trong đó.

Quyền riêng tư: chỉ lưu chữ (không ảnh), gia đình được thay bằng mã băm HMAC, và mỗi gia đình chỉ được
tính một lần cho mỗi số/đường link để không ai thổi phồng được con số.
"""

from sqlalchemy import select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import utcnow
from src.core.security import keyed_hash
from src.db.models import Event, ScamIndicator, ScamIndicatorReport, ScamReport
from src.services.analysis.indicators import Indicator, extract
from src.services.analysis.rules import KnownIndicator
from src.services.analysis.signals import detect


def family_hash(family_id: str, secret: str) -> str:
    return keyed_hash(family_id, secret, "family")


async def lookup(session: AsyncSession, indicators: list[Indicator]) -> list[KnownIndicator]:
    if not indicators:
        return []
    keys = [(i.kind, i.value) for i in indicators]
    rows = await session.execute(select(ScamIndicator).where(tuple_(ScamIndicator.kind, ScamIndicator.value).in_(keys)))
    counts = {(row.kind, row.value): row.report_count for row in rows.scalars()}
    return [KnownIndicator(i.kind, i.value, counts.get((i.kind, i.value), 0)) for i in indicators]


async def find_indicator(session: AsyncSession, indicator: Indicator) -> ScamIndicator | None:
    return await session.scalar(
        select(ScamIndicator).where(ScamIndicator.kind == indicator.kind, ScamIndicator.value == indicator.value)
    )


async def report_event(
    session: AsyncSession, event: Event, content: str, note: str, secret: str
) -> tuple[ScamReport, list[ScamIndicator]]:
    """Ghi một tin lừa đảo vào kho cộng đồng. Gọi lại cho cùng sự kiện thì không cộng thêm lần báo."""
    owner = family_hash(event.family_id, secret)
    found = detect(content)
    report = ScamReport(
        family_hash=owner,
        content=content[:2000],
        note=note[:300],
        scenarios=found.scenarios,
        signals=found.signs,
    )
    session.add(report)

    indicators: list[ScamIndicator] = []
    now = utcnow()
    for item in extract(content):
        indicator = await find_indicator(session, item)
        if indicator is None:
            indicator = ScamIndicator(kind=item.kind, value=item.value, report_count=0)
            session.add(indicator)
            await session.flush()
        already = await session.get(ScamIndicatorReport, (indicator.id, owner))
        if already is None:
            session.add(ScamIndicatorReport(indicator_id=indicator.id, family_hash=owner))
            indicator.report_count += 1
            indicator.last_reported_at = now
        indicators.append(indicator)
    event.reported_at = now
    return report, indicators

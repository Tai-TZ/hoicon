"""Kho lừa đảo: các chiêu hay gặp (để học) và tra cứu số, đường link, tài khoản đã bị cộng đồng báo."""

from typing import Annotated

from fastapi import APIRouter, Query

from src.api.deps import AuthDep, SessionDep, limit_auth
from src.knowledge.scams import SCENARIOS, SIGNS
from src.schemas.misc import PatternsOut, ScamCheckOut, ScenarioOut, SignOut
from src.services import scams
from src.services.analysis.indicators import classify

router = APIRouter(tags=["kho lừa đảo"])


@router.get("/scams/patterns", response_model=PatternsOut)
async def patterns(_: AuthDep) -> PatternsOut:
    return PatternsOut(
        signs=[SignOut(key=s.key, label=s.label, description=s.description) for s in SIGNS],
        scenarios=[
            ScenarioOut(key=s.key, title=s.title, description=s.description, advice=s.advice, examples=list(s.examples))
            for s in SCENARIOS
        ],
    )


@router.get("/scams/check", response_model=ScamCheckOut, dependencies=[limit_auth("scam-check", 30, 60)])
async def check(
    _: AuthDep, session: SessionDep, value: Annotated[str, Query(min_length=1, max_length=300)]
) -> ScamCheckOut:
    """Số điện thoại, đường link hay số tài khoản này đã bị bao nhiêu gia đình báo lừa đảo."""
    indicator = classify(value)
    if indicator is None:
        return ScamCheckOut(kind="unknown", value=value.strip()[:100], reports=0, last_reported_at=None, known=False)
    found = await scams.find_indicator(session, indicator)
    reports = found.report_count if found else 0
    return ScamCheckOut(
        kind=indicator.kind,
        value=indicator.value,
        reports=reports,
        last_reported_at=found.last_reported_at if found else None,
        known=reports > 0,
    )

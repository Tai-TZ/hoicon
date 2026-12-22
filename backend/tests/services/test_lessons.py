from datetime import date

import pytest

from src.knowledge.lessons import LESSONS, lesson_for
from src.knowledge.scams import SCENARIO_BY_KEY
from tests.services.test_rules import run

PRACTICE = [(lesson, item) for lesson in LESSONS for item in lesson.practice]


@pytest.mark.parametrize(("lesson", "item"), PRACTICE, ids=lambda value: getattr(value, "scenario", None))
def test_the_rules_agree_with_every_practice_message(lesson, item):
    result = run(item.text)
    assert (result.kind == "scam") is item.is_scam, (item.text, result.title)
    if not item.is_scam:
        assert result.risk != "red"


def test_every_lesson_teaches_a_known_scenario_with_both_kinds_of_message():
    for lesson in LESSONS:
        assert lesson.scenario in SCENARIO_BY_KEY
        assert {item.is_scam for item in lesson.practice} == {True, False}


def test_a_new_lesson_every_monday_and_none_repeats_before_all_are_used():
    assert lesson_for(date(2026, 12, 21)) == lesson_for(date(2026, 12, 27))
    seen = [lesson_for(date.fromordinal(date(2026, 12, 21).toordinal() + 7 * i))[1] for i in range(len(LESSONS))]
    assert len({lesson.scenario for lesson in seen}) == len(LESSONS)
    assert lesson_for(date(2026, 1, 1))[1] in LESSONS


async def test_both_phones_get_the_lesson_of_the_week(client, family):
    for headers in (family.parent, family.child):
        body = (await client.get("/api/v1/scams/lesson", headers=headers)).json()
        assert body["scenario"]["title"] and len(body["practice"]) >= 2
        assert date.fromisoformat(body["week"]).weekday() == 0
    assert (await client.get("/api/v1/scams/lesson")).status_code == 401

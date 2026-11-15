"""Chăm từ xa: hỏi thăm mỗi sáng, bản tin buổi tối cho người con, và nút "Câu trả lời có giúp không?"."""

from datetime import timedelta

from sqlalchemy import select

from src.core.clock import utcnow
from src.db.models import AlertDelivery, Checkin
from src.services.care import CareWorker, at_vietnam, vietnam_day
from tests.api.test_family_info import add_appointment
from tests.api.test_family_info import vietnam_day as vn_day
from tests.api.test_notes_and_settings import ask


def late_tonight():
    """23:59 hôm nay (giờ Việt Nam): đã quá giờ hỏi thăm (12:00) và giờ bản tin (20:00)."""
    return at_vietnam(vietnam_day(utcnow()), "23:59")


async def deliveries(container, kind: str) -> list[AlertDelivery]:
    async with container.sessionmaker() as session:
        return list(await session.scalars(select(AlertDelivery).where(AlertDelivery.kind == kind)))


async def checkin(client, family, status: str) -> dict:
    response = await client.post("/api/v1/checkins", json={"status": status}, headers=family.parent)
    assert response.status_code == 200, response.text
    return response.json()


# ---------------------------------------------------------------- hỏi thăm


async def test_parent_answers_and_children_see_it(client, family, container):
    answered = await checkin(client, family, "good")
    assert answered["status"] == "good" and answered["member_name"] == "Lan" and answered["answered_at"]
    listed = (await client.get("/api/v1/checkins", headers=family.child)).json()["checkins"]
    assert [(c["member_name"], c["status"]) for c in listed] == [("Lan", "good")]
    assert await deliveries(container, "checkin") == []
    by_child = await client.post("/api/v1/checkins", json={"status": "good"}, headers=family.child)
    assert by_child.status_code == 403


async def test_unwell_alerts_children_at_once(client, family, container):
    await checkin(client, family, "good")
    await checkin(client, family, "unwell")  # đổi ý trong ngày: ghi đè, vẫn một dòng
    alerts = await deliveries(container, "checkin")
    assert [(d.member_id, d.urgent, d.data["status"]) for d in alerts] == [(family.child_member_id, True, "unwell")]
    assert "Lan báo không khoẻ" == alerts[0].title
    async with container.sessionmaker() as session:
        assert len((await session.scalars(select(Checkin))).all()) == 1


async def test_no_answer_by_the_deadline_tells_children(client, family, container):
    worker = CareWorker(container.sessionmaker)
    await worker.run_once(now=at_vietnam(vietnam_day(utcnow()), "11:59"))
    assert await deliveries(container, "checkin") == []

    await worker.run_once(now=late_tonight())
    await worker.run_once(now=late_tonight())  # chạy lại không báo trùng
    alerts = await deliveries(container, "checkin")
    assert len(alerts) == 1 and alerts[0].urgent is False and alerts[0].data["status"] == "missed"

    # Bố mẹ trả lời muộn: "chưa trả lời" thành "khoẻ".
    late = await checkin(client, family, "good")
    assert late["status"] == "good"


async def test_unpaired_parents_and_disabled_checkins_are_left_alone(client, family, container):
    await client.post("/api/v1/members", json={"role": "parent", "display_name": "Bố Hùng"}, headers=family.child)
    worker = CareWorker(container.sessionmaker)
    await client.patch("/api/v1/family/settings", json={"checkin_enabled": False}, headers=family.child)
    await worker.run_once(now=late_tonight())
    assert await deliveries(container, "checkin") == []

    await client.patch("/api/v1/family/settings", json={"checkin_enabled": True}, headers=family.child)
    await worker.run_once(now=late_tonight())
    # Chỉ mẹ (đã ghép máy) bị ghi "chưa trả lời"; bố chưa có máy thì thôi.
    assert [d.data["member_id"] for d in await deliveries(container, "checkin")] == [family.parent_member_id]


async def test_checkin_time_settings_are_validated(client, family):
    bad = await client.patch(
        "/api/v1/family/settings", json={"checkin_time": "13:00", "checkin_deadline": "12:00"}, headers=family.child
    )
    assert bad.status_code == 422 and "Giờ báo con" in bad.json()["detail"]


# ---------------------------------------------------------------- bản tin buổi tối


async def test_evening_digest_summarises_the_day_once(client, family, container):
    await ask(client, family, "Hôm nay thứ mấy")  # Hỏi Con tự trả lời
    await ask(client, family, "Nấu canh chua thế nào")  # chuyển cho con, chưa ai trả lời
    await checkin(client, family, "good")
    await add_appointment(client, family, vn_day(1, 8, 30))

    worker = CareWorker(container.sessionmaker)
    await worker.run_once(now=late_tonight())
    await worker.run_once(now=late_tonight() + timedelta(seconds=30))
    sent = await deliveries(container, "digest")
    assert len(sent) == 1 and sent[0].title == "Hôm nay của mẹ"
    assert sent[0].body == (
        "Hôm nay mẹ hỏi 2 câu: Hỏi Con đã trả lời 1, 1 câu còn chờ bạn. Sáng nay Lan khoẻ. Mai 08:30 Khám tim."
    )
    digest = (await client.get("/api/v1/digest", headers=family.child)).json()
    assert digest["text"] == sent[0].body and digest["waiting"] == 1 and digest["tomorrow"][0]["title"] == "Khám tim"
    assert (await client.get("/api/v1/digest", headers=family.parent)).status_code == 403


async def test_digest_can_be_turned_off_or_moved(client, family, container):
    await client.patch("/api/v1/members/me/settings", json={"digest_enabled": False}, headers=family.child)
    await CareWorker(container.sessionmaker).run_once(now=late_tonight())
    assert await deliveries(container, "digest") == []

    await client.patch(
        "/api/v1/members/me/settings", json={"digest_enabled": True, "digest_time": "23:00"}, headers=family.child
    )
    worker = CareWorker(container.sessionmaker)
    await worker.run_once(now=at_vietnam(vietnam_day(utcnow()), "22:59"))
    assert await deliveries(container, "digest") == []
    await worker.run_once(now=late_tonight())
    assert len(await deliveries(container, "digest")) == 1


async def test_quiet_day_digest_is_reassuring(client, family, container):
    await CareWorker(container.sessionmaker).run_once(now=late_tonight())
    body = (await deliveries(container, "digest"))[0].body
    assert body.startswith("Hôm nay mẹ chưa hỏi gì.") and "chưa trả lời hỏi thăm" in body


# ---------------------------------------------------------------- câu trả lời có giúp không


async def test_parent_marks_an_answer_helpful(client, family):
    event = await ask(client, family, "Hôm nay thứ mấy")
    assert event["helpful"] is None
    marked = await client.post(f"/api/v1/events/{event['id']}/helpful", json={"helpful": True}, headers=family.parent)
    assert marked.json()["helpful"] is True


# ---------------------------------------------------------------- số liệu dùng thử


async def test_pilot_stats_count_without_reading_content(client, family, container):
    from src.stats import collect, render

    await ask(client, family, "Hôm nay thứ mấy")
    forwarded = await ask(client, family, "Nấu canh chua thế nào")
    await client.post(
        "/api/v1/replies", json={"event_id": forwarded["id"], "text": "Con gửi công thức"}, headers=family.child
    )
    first = (await client.get("/api/v1/events?limit=1&cursor=", headers=family.parent)).json()["events"]
    await client.post(f"/api/v1/events/{first[0]['id']}/helpful", json={"helpful": True}, headers=family.parent)
    await checkin(client, family, "good")

    async with container.sessionmaker() as session:
        stats = await collect(session, days=28)
    assert (stats.questions, stats.answered_by_hoicon, stats.forwarded, stats.forwarded_replied) == (2, 1, 1, 1)
    assert stats.by_source == {"rules": 1} and stats.helpful_yes == 1 and stats.checkins_answered == 1
    report = render(stats)
    assert "Hỏi Con tự trả lời, không làm phiền con: 1 (50%)" in report
    assert "canh chua" not in report

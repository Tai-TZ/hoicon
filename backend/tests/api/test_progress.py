"""Thang chuyển tiếp trên máy bố mẹ: câu hỏi đang chờ ai, nói đúng sự thật từng bước."""

from datetime import UTC, datetime, timedelta

from tests.conftest import register_push


async def ask(client, family, text: str) -> dict:
    response = await client.post("/api/v1/ask", json={"text": text}, headers=family.parent)
    assert response.status_code == 200, response.text
    return response.json()


async def get(client, family, event_id: str) -> dict:
    return (await client.get(f"/api/v1/events/{event_id}", headers=family.parent)).json()


async def test_forwarded_question_shows_each_step_until_the_child_replies(client, family, container):
    await register_push(client, family.child)
    event = await ask(client, family, "Nấu canh chua thế nào hả con")
    assert event["progress"]["children"] == [{"name": "Tài", "status": "sending", "at": None}]
    assert event["progress"]["remind_at"] is None  # chỉ cảnh báo Đỏ mới được nhắc lại

    await container.dispatcher.run_once()
    sent = (await get(client, family, event["id"]))["progress"]["children"][0]
    assert sent["status"] == "sent" and sent["at"] is not None

    await client.post(f"/api/v1/events/{event['id']}/seen", headers=family.child)
    reply = {"event_id": event["id"], "text": "Mẹ cho me vào nấu cùng cá nhé"}
    assert (await client.post("/api/v1/replies", json=reply, headers=family.child)).status_code == 201
    done = await get(client, family, event["id"])
    assert done["alert_status"] == "seen" and done["seen_by"] == "Tài"
    assert done["progress"]["replied_by"] == "Tài" and done["progress"]["replied_at"] is not None


async def test_red_alert_says_when_it_will_remind_and_when_it_did(client, family, container):
    await register_push(client, family.child)
    event = await ask(client, family, "Mẹ đau ngực, khó thở")
    created = datetime.fromisoformat(event["created_at"])
    await container.dispatcher.run_once()
    waiting = (await get(client, family, event["id"]))["progress"]
    assert datetime.fromisoformat(waiting["remind_at"]) == created + timedelta(minutes=10)

    await container.dispatcher.run_once(now=created + timedelta(minutes=11))
    reminded = (await get(client, family, event["id"]))["progress"]
    assert reminded["remind_at"] is None and reminded["reminded_at"] is not None


async def test_child_in_quiet_hours_is_shown_with_the_time_they_will_be_told(client, family, monkeypatch):
    quiet = {"quiet_start": "22:00", "quiet_end": "06:00"}
    await client.patch("/api/v1/members/me/settings", json=quiet, headers=family.child)
    night = datetime(2030, 1, 1, 16, 0, tzinfo=UTC)  # 23:00 giờ Việt Nam
    monkeypatch.setattr("src.api.routes.events.utcnow", lambda: night)
    event = await ask(client, family, "Nấu canh chua thế nào hả con")
    step = event["progress"]["children"][0]
    assert step["status"] == "quiet"
    assert datetime.fromisoformat(step["at"]) == datetime(2030, 1, 1, 23, 0, tzinfo=UTC)  # 06:00 sáng
    # Cấp cứu là khẩn: không chờ giờ yên tĩnh.
    urgent = await ask(client, family, "Mẹ đau ngực, khó thở")
    assert urgent["progress"]["children"][0]["status"] == "sending"


async def test_child_without_a_phone_ready_is_shown_as_not_reached(client, family, container):
    event = await ask(client, family, "Nấu canh chua thế nào hả con")
    await container.dispatcher.run_once()
    done = await get(client, family, event["id"])
    assert done["alert_status"] == "failed"
    assert done["progress"]["children"] == [{"name": "Tài", "status": "failed", "at": None}]


async def test_self_answered_questions_and_lists_have_no_ladder(client, family):
    await client.post(
        "/api/v1/notes", json={"question": "Khi nào con về thăm nhà", "answer": "Thứ bảy con về."}, headers=family.child
    )
    event = await ask(client, family, "Khi nào con về thăm nhà")
    assert event["analyzer"] == "note" and event["progress"] is None
    await ask(client, family, "Nấu canh chua thế nào hả con")
    listed = (await client.get("/api/v1/events", headers=family.parent)).json()["events"]
    assert all(e["progress"] is None for e in listed)

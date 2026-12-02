"""Gợi ý viết lời dặn: bố mẹ hỏi một chuyện nhiều lần trong tuần thì nhắc người con viết sẵn câu trả lời."""

from datetime import timedelta

from sqlalchemy import update

from src.core.clock import utcnow
from src.db.models import Event
from src.services.care import CareWorker, at_vietnam, vietnam_day


async def ask(client, family, text: str) -> dict:
    response = await client.post("/api/v1/ask", json={"text": text}, headers=family.parent)
    assert response.status_code == 200, response.text
    return response.json()


async def hints(client, family) -> list[dict]:
    response = await client.get("/api/v1/notes/hints", headers=family.child)
    assert response.status_code == 200, response.text
    return response.json()["hints"]


async def test_question_asked_twice_becomes_a_hint_with_the_childs_reply_as_draft(client, family):
    first = await ask(client, family, "Khi nào con về thăm nhà")
    reply = {"event_id": first["id"], "text": "Thứ bảy này con về mẹ nhé"}
    assert (await client.post("/api/v1/replies", json=reply, headers=family.child)).status_code == 201
    await ask(client, family, "Thuốc tiểu đường uống lúc nào")  # hỏi một lần: chưa gợi ý
    second = await ask(client, family, "Bao giờ con về thăm nhà hả con")

    found = await hints(client, family)
    assert len(found) == 1
    hint = found[0]
    assert hint["question"] == "Bao giờ con về thăm nhà hả con" and hint["count"] == 2
    assert hint["event_ids"] == [second["id"], first["id"]]
    assert (hint["draft_answer"], hint["draft_from"]) == ("Thứ bảy này con về mẹ nhé", "reply")
    assert (await client.get("/api/v1/notes/hints", headers=family.parent)).status_code == 403


async def test_writing_the_note_from_a_hint_closes_it(client, family):
    await ask(client, family, "Số điện thoại bác sĩ Lan là bao nhiêu")
    await ask(client, family, "Bác sĩ Lan số điện thoại bao nhiêu con")
    [hint] = await hints(client, family)
    body = {
        "question": "Số điện thoại bác sĩ Lan",
        "answer": "Số bác sĩ Lan là 0912 345 678 mẹ nhé.",
        "hint_event_ids": hint["event_ids"],
    }
    assert (await client.post("/api/v1/notes", json=body, headers=family.child)).status_code == 201
    assert await hints(client, family) == []
    # Lần sau bố mẹ hỏi thì lời dặn trả lời luôn.
    assert (await ask(client, family, "Số điện thoại bác sĩ Lan"))["analyzer"] == "note"


async def test_a_dismissed_hint_does_not_come_back(client, family):
    await ask(client, family, "Khi nào con về thăm nhà")
    await ask(client, family, "Bao giờ con về thăm nhà")
    [hint] = await hints(client, family)
    close = {"event_ids": hint["event_ids"]}
    assert (await client.post("/api/v1/notes/hints/close", json=close, headers=family.child)).status_code == 204
    assert await hints(client, family) == []
    # Hỏi thêm lần nữa: một câu mới thì chưa đủ hai lần.
    await ask(client, family, "Khi nào con về thăm nhà")
    assert await hints(client, family) == []
    bad = await client.post("/api/v1/notes/hints/close", json={"event_ids": []}, headers=family.child)
    assert bad.status_code == 422


async def test_scam_questions_and_old_questions_are_not_hints(client, family, container):
    for _ in range(2):
        await ask(client, family, "Có người gọi xin chuyển tiền gấp ngay hôm nay thì làm sao")
    # Mật khẩu là dấu hiệu lừa đảo cho bộ luật: không trả lời bằng lời dặn soạn sẵn.
    await ask(client, family, "Mật khẩu wifi nhà mình là gì hả con")
    await ask(client, family, "Con ơi mật khẩu wifi là gì")
    assert await hints(client, family) == []

    await ask(client, family, "Mất điện thì gọi ai")
    await ask(client, family, "Mất điện gọi ai hả con")
    async with container.sessionmaker() as session:
        await session.execute(update(Event).values(created_at=utcnow() - timedelta(days=8)))
        await session.commit()
    assert await hints(client, family) == []


async def test_evening_digest_mentions_a_question_asked_again_today(client, family, container):
    await ask(client, family, "Khi nào con về thăm nhà")
    await ask(client, family, "Bao giờ con về thăm nhà")
    today = vietnam_day(utcnow())
    await CareWorker(container.sessionmaker).run_once(now=at_vietnam(today, "23:59"))
    digest = (await client.get("/api/v1/digest", headers=family.child)).json()
    assert digest["note_hint"] == "Bao giờ con về thăm nhà"
    assert "Mẹ lại hỏi “Bao giờ con về thăm nhà” (2 lần trong tuần)." in digest["text"]

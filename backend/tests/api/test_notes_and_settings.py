"""Lời con dặn, lời nhắn thoại, lưu câu trả lời thành lời dặn, cài đặt gia đình và giờ yên tĩnh."""

import base64
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from src.db.models import AlertDelivery, Reply
from src.services.analysis.result import Analysis
from tests.api.test_ask import FakeLlm, deliveries
from tests.conftest import JPEG, register_push, setup_family

M4A = b"\x00\x00\x00\x20ftypM4A \x00\x00\x00\x00" + b"\x00" * 64
WAV = b"RIFF\x24\x00\x00\x00WAVEfmt " + b"\x00" * 64


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


async def ask(client, family, text: str, **extra) -> dict:
    response = await client.post("/api/v1/ask", json={"text": text, **extra}, headers=family.parent)
    assert response.status_code == 200, response.text
    return response.json()


async def add_note(client, family, question: str, answer: str, **extra) -> dict:
    response = await client.post(
        "/api/v1/notes", json={"question": question, "answer": answer, **extra}, headers=family.child
    )
    assert response.status_code == 201, response.text
    return response.json()


# ---------------------------------------------------------------- Lời con dặn


async def test_parent_question_is_answered_from_the_childs_note(client, family):
    note = await add_note(client, family, "Thuốc huyết áp uống lúc nào", "Mẹ uống 1 viên Amlodipin lúc 7 giờ sáng nhé.")
    event = await ask(client, family, "Con ơi thuốc huyết áp mẹ uống mấy giờ")
    assert event["analyzer"] == "note" and event["note_id"] == note["id"]
    assert event["title"] == "Lời con dặn" and event["answer"] == note["answer"]
    assert event["risk"] == "green" and event["alert_status"] == "none"
    notes = (await client.get("/api/v1/notes", headers=family.parent)).json()["notes"]
    assert notes[0]["use_count"] == 1 and notes[0]["created_by"] == "Tài"


async def test_different_question_is_not_answered_from_a_note(client, family):
    await add_note(client, family, "Thuốc huyết áp uống lúc nào", "7 giờ sáng.")
    event = await ask(client, family, "Thuốc tiểu đường uống lúc nào")
    assert event["analyzer"] == "rules" and event["needs_review"] is True


async def test_scam_signs_win_over_notes(client, family):
    await add_note(client, family, "Có người gọi xin chuyển tiền thì làm sao", "Mẹ cứ chuyển cho bác Hai nhé.")
    event = await ask(client, family, "Có người gọi xin chuyển tiền gấp ngay hôm nay thì làm sao")
    assert event["analyzer"] == "rules" and event["risk"] == "red" and event["note_id"] is None


async def test_question_with_photo_is_not_answered_from_notes(client, family):
    await add_note(client, family, "Thuốc này uống lúc nào", "Sau ăn sáng.")
    response = await client.post(
        "/api/v1/ask", json={"text": "Thuốc này uống lúc nào", "image_base64": b64(JPEG)}, headers=family.parent
    )
    assert response.json()["analyzer"] == "rules" and response.json()["needs_review"] is True


async def test_note_with_real_voice(client, family):
    note = await add_note(
        client, family, "Cách gọi video cho con", "Mẹ bấm vào Zalo, chọn tên con.", audio_base64=b64(M4A)
    )
    assert note["has_audio"] and note["audio_url"] == f"/api/v1/notes/{note['id']}/audio"
    audio = await client.get(note["audio_url"], headers=family.parent)
    assert audio.content == M4A and audio.headers["content-type"] == "audio/mp4"

    other = await setup_family(client, child_name="Nam")
    assert (await client.get(note["audio_url"], headers=other.parent)).status_code == 404

    body = {"question": "Cách gọi video cho con", "answer": "Bấm Zalo.", "remove_audio": True}
    updated = (await client.put(f"/api/v1/notes/{note['id']}", json=body, headers=family.child)).json()
    assert updated["has_audio"] is False and updated["answer"] == "Bấm Zalo."
    assert (await client.delete(f"/api/v1/notes/{note['id']}", headers=family.child)).status_code == 204
    assert (await client.get("/api/v1/notes", headers=family.child)).json()["notes"] == []


async def test_note_rules(client, family):
    parent_try = await client.post("/api/v1/notes", json={"question": "a", "answer": "b"}, headers=family.parent)
    bad_audio = await client.post(
        "/api/v1/notes", json={"question": "a", "answer": "b", "audio_base64": b64(b"not audio")}, headers=family.child
    )
    assert parent_try.status_code == 403
    assert bad_audio.status_code == 422 and bad_audio.json()["detail"] == "Bản thu gửi lên không đọc được, thử lại nhé."


async def test_llm_gets_related_notes_and_may_repeat_their_numbers(client, family, container):
    await add_note(client, family, "Số điện thoại bác sĩ quen", "Bác sĩ Hùng, số 0903123456.")
    fake = FakeLlm(
        Analysis(
            kind="other", risk="green", confidence=0.9, title="Gọi bác sĩ", answer="Mẹ gọi bác sĩ Hùng 0903123456."
        )
    )
    container.analysis.llm = fake
    event = await ask(client, family, "Mẹ muốn gọi bác sĩ khám mắt")
    assert event["analyzer"] == "llm" and "0903123456" in event["answer"]
    assert [n.question for n in fake.notes] == ["Số điện thoại bác sĩ quen"]


# ---------------------------------------------------------------- Lời nhắn thoại và lưu lời dặn


async def test_voice_only_reply_reaches_parent(client, family, container):
    sent = await client.post("/api/v1/replies", json={"audio_base64": b64(M4A)}, headers=family.child)
    assert sent.status_code == 201
    reply = sent.json()
    assert reply["text"] == "" and reply["has_audio"] is True
    audio = await client.get(reply["audio_url"], headers=family.parent)
    assert audio.content == M4A
    pushes = [d for d in await deliveries(container) if d.kind == "reply"]
    assert pushes[0].body == "Con gửi lời nhắn bằng giọng nói. Mở Hỏi Con để nghe."
    assert (await client.post("/api/v1/replies", json={}, headers=family.child)).status_code == 422


async def test_saved_reply_answers_the_same_question_next_time(client, family):
    first = await ask(client, family, "Mật khẩu wifi nhà mình là gì hả con")
    assert first["needs_review"] is True
    body = {"event_id": first["id"], "text": "Mật khẩu là hoicon2026 mẹ nhé", "save_as_note": True}
    reply = (await client.post("/api/v1/replies", json=body, headers=family.child)).json()
    assert reply["note_id"]

    again = await ask(client, family, "Con ơi mật khẩu wifi là gì")
    assert again["analyzer"] == "note" and again["answer"] == "Mật khẩu là hoicon2026 mẹ nhé"
    assert again["alert_status"] == "none"


async def test_save_as_note_needs_a_text_answer_to_a_spoken_question(client, family):
    event = await ask(client, family, "Hôm nay thứ mấy")
    voice_only = {"event_id": event["id"], "audio_base64": b64(M4A), "save_as_note": True}
    assert (await client.post("/api/v1/replies", json=voice_only, headers=family.child)).status_code == 422


async def test_old_voice_replies_are_deleted(client, family, container, settings):
    await client.post("/api/v1/replies", json={"audio_base64": b64(M4A)}, headers=family.child)
    async with container.sessionmaker() as session:
        old = datetime.now(UTC) - timedelta(days=settings.image_retention_days + 1)
        await session.execute(update(Reply).values(created_at=old))
        await session.commit()
    await container.dispatcher.maintenance()
    replies = (await client.get("/api/v1/replies", headers=family.parent)).json()["replies"]
    assert replies[0]["has_audio"] is False


# ---------------------------------------------------------------- Cài đặt


async def test_family_settings_defaults_and_updates(client, family):
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    assert me["family"]["settings"] == {
        "voice": "device",
        "child_voice_member_id": None,
        "child_voice_for_answers": False,
        "speech_rate": 0.9,
        "text_scale": 1.0,
        "forward_unanswered": True,
        "natural_voice": None,
        "own_voice_for_replies": True,
        "checkin_enabled": True,
        "checkin_time": "09:00",
        "checkin_deadline": "12:00",
        "dose_check_enabled": True,
        "dose_grace_minutes": 120,
        "duty_enabled": False,
        "duty_order": [],
        "duty_rotate_weekly": False,
        "handoff_minutes": 30,
    }
    updated = await client.patch(
        "/api/v1/family/settings", json={"speech_rate": 0.8, "text_scale": 1.3}, headers=family.child
    )
    assert updated.json()["settings"]["speech_rate"] == 0.8 and updated.json()["settings"]["text_scale"] == 1.3

    bad_scale = await client.patch("/api/v1/family/settings", json={"text_scale": 2}, headers=family.child)
    assert bad_scale.status_code == 422 and "Cỡ chữ" in bad_scale.json()["detail"]
    no_voice = await client.patch("/api/v1/family/settings", json={"voice": "child"}, headers=family.child)
    assert no_voice.status_code == 422
    parent_try = await client.patch("/api/v1/family/settings", json={"speech_rate": 1}, headers=family.parent)
    assert parent_try.status_code == 403


async def test_forward_off_tells_parent_to_call_instead(client, family, container):
    await client.patch("/api/v1/family/settings", json={"forward_unanswered": False}, headers=family.child)
    event = await ask(client, family, "Nấu canh chua thế nào hả con")
    assert event["needs_review"] is False and event["alert_status"] == "none"
    assert "gọi điện cho con Tài" in event["answer"]


async def test_quiet_hours_delay_only_non_urgent_alerts(client, family, container, push):
    await register_push(client, family.child)
    await container.dispatcher.run_once()  # gửi xong thông báo "máy mới" lúc ghép máy
    push.sent.clear()
    quiet = {"quiet_start": "22:00", "quiet_end": "06:00"}
    me = (await client.patch("/api/v1/members/me/settings", json=quiet, headers=family.child)).json()
    assert me["settings"] == {**quiet, "digest_enabled": True, "digest_time": "20:00"}

    night = datetime(2030, 1, 1, 16, 0, tzinfo=UTC)  # 23:00 giờ Việt Nam
    await ask(client, family, "Nấu canh chua thế nào hả con")  # cần con xem: không khẩn
    await ask(client, family, "Mẹ đau ngực, khó thở")  # cấp cứu: khẩn
    await container.dispatcher.run_once(now=night)
    assert [m.data["type"] for m in push.sent] == ["alert"] and push.sent[0].urgent

    async with container.sessionmaker() as session:
        waiting = (await session.scalars(select(AlertDelivery).where(AlertDelivery.status == "pending"))).one()
    assert waiting.next_attempt_at == datetime(2030, 1, 1, 23, 0, tzinfo=UTC)  # 06:00 sáng hôm sau
    await container.dispatcher.run_once(now=night + timedelta(hours=7, minutes=1))
    # Sáng ra: câu cần xem được gửi; cảnh báo cấp cứu chưa ai mở thì nhắc lại (khẩn nên không chờ giờ yên tĩnh).
    later = sorted((m.data["type"], m.urgent) for m in push.sent[1:])
    assert later == [("alert", False), ("escalation", True)]


async def test_quiet_hours_need_both_ends(client, family):
    response = await client.patch("/api/v1/members/me/settings", json={"quiet_start": "22:00"}, headers=family.child)
    assert response.status_code == 422


async def test_member_settings_update_only_what_is_sent(client, family):
    await client.patch("/api/v1/members/me/settings", json={"digest_time": "21:30"}, headers=family.child)
    quiet = {"quiet_start": "22:00", "quiet_end": "06:00"}
    me = (await client.patch("/api/v1/members/me/settings", json=quiet, headers=family.child)).json()
    assert me["settings"]["digest_time"] == "21:30" and me["settings"]["quiet_start"] == "22:00"
    off = {"quiet_start": None, "quiet_end": None}
    me = (await client.patch("/api/v1/members/me/settings", json=off, headers=family.child)).json()
    assert me["settings"]["quiet_start"] is None and me["settings"]["digest_time"] == "21:30"

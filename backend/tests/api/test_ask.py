import base64

from sqlalchemy import select

from src.db.models import AlertDelivery
from src.services.analysis.result import Analysis, DrugItem, DrugQuestion
from tests.conftest import JPEG

POLICE_SCAM = (
    "Tôi là cán bộ công an quận, bà liên quan đường dây rửa tiền. Bà phải chuyển tiền vào tài khoản tạm giữ "
    "ngay hôm nay và không được nói với ai, kể cả con cái."
)


async def deliveries(container) -> list[AlertDelivery]:
    """Thông báo về câu hỏi và câu trả lời (bỏ thông báo "máy mới vào gia đình" sinh ra lúc ghép máy)."""
    async with container.sessionmaker() as session:
        query = select(AlertDelivery).where(AlertDelivery.kind != "device").order_by(AlertDelivery.id)
        return list(await session.scalars(query))


async def ask(client, headers, **body) -> dict:
    response = await client.post("/api/v1/ask", json=body, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_scam_text_is_red_and_queues_alert_for_children(client, family, container):
    event = await ask(client, family.parent, text=POLICE_SCAM)
    assert event["kind"] == "scam" and event["risk"] == "red"
    assert event["analyzer"] == "rules"
    assert "Đòi chuyển tiền" in event["signals"] and "Bắt giữ bí mật" in event["signals"]
    assert "Không chuyển tiền" in event["actions"]
    assert event["alert_status"] == "pending" and event["asked_by"] == "Lan"
    queued = await deliveries(container)
    assert [(d.member_id, d.channel, d.urgent) for d in queued] == [(family.child_member_id, "push", True)]
    assert "Mẹ nhận tin nghi lừa đảo" in queued[0].body


async def test_emergency_is_red(client, family):
    event = await ask(client, family.parent, text="Mẹ đau ngực, khó thở quá")
    assert event["kind"] == "emergency" and event["risk"] == "red" and "115" in event["answer"]


async def test_time_question_is_answered_without_alert(client, family, container):
    event = await ask(client, family.parent, text="Hôm nay thứ mấy hả con")
    assert event["risk"] == "green" and event["alert_status"] == "none"
    assert event["title"].startswith("Bây giờ là")
    assert await deliveries(container) == []


async def test_photo_without_ai_goes_to_child(client, family, container):
    event = await ask(client, family.parent, image_base64=base64.b64encode(JPEG).decode())
    assert event["needs_review"] is True and event["risk"] == "yellow"
    assert event["image_url"] == f"/api/v1/events/{event['id']}/image"
    queued = await deliveries(container)
    assert len(queued) == 1 and queued[0].urgent is False

    image = await client.get(event["image_url"], headers=family.child)
    assert image.status_code == 200 and image.content == JPEG
    assert image.headers["content-type"] == "image/jpeg"


async def test_photo_is_encrypted_on_disk(client, family, settings):
    await ask(client, family.parent, image_base64=base64.b64encode(JPEG).decode())
    stored = next(settings.storage_path.rglob("*.bin")).read_bytes()
    assert JPEG not in stored and stored.startswith(b"HC1")


async def test_retry_with_same_request_id_does_not_duplicate(client, family, container):
    first = await ask(client, family.parent, text=POLICE_SCAM, client_request_id="req-1")
    again = await ask(client, family.parent, text=POLICE_SCAM, client_request_id="req-1")
    assert again["id"] == first["id"]
    assert len(await deliveries(container)) == 1


async def test_follow_up_keeps_thread(client, family):
    first = await ask(client, family.parent, text="Hôm nay thứ mấy")
    second = await ask(client, family.parent, text="Còn mấy giờ rồi", thread_id=first["thread_id"])
    assert second["thread_id"] == first["thread_id"]


async def test_ask_validation(client, family):
    empty = await client.post("/api/v1/ask", json={"text": "   "}, headers=family.parent)
    not_base64 = await client.post("/api/v1/ask", json={"image_base64": "@@@"}, headers=family.parent)
    not_image = await client.post(
        "/api/v1/ask", json={"image_base64": base64.b64encode(b"MZ\x90 not an image").decode()}, headers=family.parent
    )
    assert [r.status_code for r in (empty, not_base64, not_image)] == [422, 422, 422]


async def test_too_large_image_is_rejected(client, family, container):
    container.settings.max_image_bytes = 10
    response = await client.post(
        "/api/v1/ask", json={"image_base64": base64.b64encode(JPEG).decode()}, headers=family.parent
    )
    assert response.status_code == 413


async def test_child_sees_events_and_marks_seen(client, family):
    event = await ask(client, family.parent, text=POLICE_SCAM)
    listed = (await client.get("/api/v1/events?risk=red", headers=family.child)).json()
    assert [e["id"] for e in listed["events"]] == [event["id"]]

    seen = (await client.post(f"/api/v1/events/{event['id']}/seen", headers=family.child)).json()
    assert seen["alert_status"] == "seen" and seen["seen_by"] == "Tài"
    from_parent = (await client.get(f"/api/v1/events/{event['id']}", headers=family.parent)).json()
    assert from_parent["alert_status"] == "seen"
    assert (await client.post(f"/api/v1/events/{event['id']}/seen", headers=family.parent)).status_code == 403


async def test_events_paginate_with_cursor(client, family):
    ids = [(await ask(client, family.parent, text=f"Hôm nay thứ mấy {n}"))["id"] for n in range(5)]
    first = (await client.get("/api/v1/events?limit=2", headers=family.child)).json()
    second = (await client.get(f"/api/v1/events?limit=2&cursor={first['next_cursor']}", headers=family.child)).json()
    third = (await client.get(f"/api/v1/events?limit=2&cursor={second['next_cursor']}", headers=family.child)).json()
    got = [e["id"] for page in (first, second, third) for e in page["events"]]
    assert got == list(reversed(ids)) and third["next_cursor"] is None


async def test_feedback_is_saved(client, family):
    event = await ask(client, family.parent, text=POLICE_SCAM)
    body = {"verdict": "wrong", "note": "Đây là tin thật của ngân hàng"}
    marked = (await client.post(f"/api/v1/events/{event['id']}/feedback", json=body, headers=family.child)).json()
    assert marked["feedback"] == "wrong"


class FakeLlm:
    def __init__(self, result: Analysis | Exception) -> None:
        self.result = result
        self.calls = 0

    async def analyze(self, inp, known, notes=None):
        self.notes = notes
        self.inp = inp
        self.calls += 1
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


async def test_llm_failure_falls_back_to_rules(client, family, container):
    container.analysis.llm = FakeLlm(RuntimeError("503 quá tải"))
    event = await ask(client, family.parent, text=POLICE_SCAM)
    assert event["analyzer"] == "rules" and event["risk"] == "red"


async def test_llm_cannot_call_a_scam_safe(client, family, container):
    container.analysis.llm = FakeLlm(
        Analysis(kind="other", risk="green", confidence=0.9, title="Tin này an toàn", answer="Bình thường mẹ nhé.")
    )
    event = await ask(client, family.parent, text=POLICE_SCAM)
    assert event["risk"] == "red" and event["title"] != "Tin này an toàn"
    assert event["needs_review"] is True and event["analyzer"] == "llm"


async def test_llm_yellow_scam_alerts_children(client, family, container):
    container.analysis.llm = FakeLlm(
        Analysis(kind="scam", risk="yellow", confidence=0.9, title="Tin này cần hỏi lại", answer="Mẹ hỏi con trước.")
    )
    event = await ask(client, family.parent, text="Có người nhắn tin bảo mẹ nhận quà")
    assert event["risk"] == "yellow" and event["needs_review"] is True
    assert event["alert_status"] == "pending" and await deliveries(container)


async def test_llm_yellow_document_stays_in_feed_without_alert(client, family, container):
    container.analysis.llm = FakeLlm(
        Analysis(kind="document", risk="yellow", confidence=0.9, title="Giấy báo học phí", answer="Hạn nộp tuần sau.")
    )
    event = await ask(client, family.parent, text="Giấy này là gì")
    assert event["risk"] == "yellow" and event["needs_review"] is False
    assert event["alert_status"] == "none" and not await deliveries(container)


async def test_llm_prescription_is_confirmed_by_parent(client, family, container):
    container.analysis.llm = FakeLlm(
        Analysis(
            kind="prescription",
            risk="yellow",
            confidence=0.7,
            title="Đơn thuốc huyết áp",
            answer="Con đọc được hai thuốc.",
            prescription_items=[
                DrugItem(drug="Amlodipin 5mg", dose="1 viên", times=["7:00"]),
                DrugItem(drug="Metformin 500mg", dose="1 viên", times=["07:00", "19h00", "25:00"]),
            ],
            prescription_questions=[
                DrugQuestion(item_index=1, text="Metformin uống hai lần phải không mẹ?"),
                DrugQuestion(item_index=9, text="Câu trỏ sai thuốc bị bỏ"),
            ],
        )
    )
    event = await ask(client, family.parent, image_base64=base64.b64encode(JPEG).decode())
    prescription = event["prescription"]
    assert prescription["status"] == "pending"
    assert [i["times"] for i in prescription["items"]] == [["07:00"], ["07:00", "19:00"]]
    assert [q["id"] for q in prescription["questions"]] == ["q1"]

    confirmed = await client.post(
        f"/api/v1/prescriptions/{prescription['id']}/confirm",
        json={"answers": {"q1": "Không phải"}},
        headers=family.parent,
    )
    body = confirmed.json()
    assert [s["drug"] for s in body["schedule"]] == ["Amlodipin 5mg"]
    assert body["needs_child"] == ["Metformin 500mg"]
    medications = (await client.get("/api/v1/medications", headers=family.parent)).json()["items"]
    assert [m["drug"] for m in medications] == ["Amlodipin 5mg"]


async def test_answer_never_contains_links_or_invented_numbers(client, family, container):
    container.analysis.llm = FakeLlm(
        Analysis(
            kind="document",
            risk="green",
            confidence=0.9,
            title="Giấy báo điện",
            answer="Mẹ gọi tổng đài 0911222333 hoặc vào evn-thanhtoan.com, gọi con 0912345678, cấp cứu 115.",
        )
    )
    event = await ask(client, family.parent, text="Giấy báo tiền điện tháng này")
    assert "0911222333" not in event["answer"] and "evn-thanhtoan.com" not in event["answer"]
    assert "0912345678" in event["answer"] and "115" in event["answer"]

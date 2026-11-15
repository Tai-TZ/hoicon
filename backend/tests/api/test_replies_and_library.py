"""Câu con trả lời, tủ thuốc nhập tay, kho lừa đảo cộng đồng, giọng đọc."""

import base64

import httpx

from src.services.voice.gemini import GeminiVoice
from src.services.voice.service import VoiceService
from tests.api.test_ask import POLICE_SCAM, deliveries
from tests.conftest import JPEG, setup_family

SCAM_WITH_NUMBER = POLICE_SCAM + " Gọi lại số 0389 111 222, STK 1903 5555 6666 Techcombank, xem tại congan-xacminh.top"


async def test_reply_reaches_parent_with_cursor_and_push(client, family, container):
    event = (await client.post("/api/v1/ask", json={"text": POLICE_SCAM}, headers=family.parent)).json()
    sent = await client.post(
        "/api/v1/replies", json={"event_id": event["id"], "text": "Con ổn, mẹ đừng chuyển tiền"}, headers=family.child
    )
    assert sent.status_code == 201
    reply = sent.json()
    assert reply["from_name"] == "Tài"

    got = (await client.get("/api/v1/replies?after=0", headers=family.parent)).json()["replies"]
    assert [r["text"] for r in got] == ["Con ổn, mẹ đừng chuyển tiền"]
    assert (await client.get(f"/api/v1/replies?after={reply['id']}", headers=family.parent)).json()["replies"] == []

    reply_pushes = [d for d in await deliveries(container) if d.kind == "reply"]
    assert [(d.member_id, d.body) for d in reply_pushes] == [(family.parent_member_id, "Con ổn, mẹ đừng chuyển tiền")]


async def test_child_enters_prescription_from_parent_photo(client, family):
    photo = (
        await client.post("/api/v1/ask", json={"image_base64": base64.b64encode(JPEG).decode()}, headers=family.parent)
    ).json()
    body = {
        "title": "Đơn khám tim mạch 14/11",
        "event_id": photo["id"],
        "items": [
            {"drug": "Amlodipin 5mg", "dose": "1 viên", "times": ["07:00"], "note": "sau ăn"},
            {"drug": "Aspirin 81mg", "dose": "1 viên", "times": ["19:00", "07:00"]},
        ],
    }
    created = await client.post("/api/v1/prescriptions", json=body, headers=family.child)
    assert created.status_code == 201
    prescription = created.json()
    assert prescription["status"] == "confirmed" and prescription["source"] == "manual"
    assert prescription["items"][1]["times"] == ["07:00", "19:00"]

    meds = (await client.get("/api/v1/medications", headers=family.parent)).json()["items"]
    assert [(m["drug"], m["times"]) for m in meds] == [
        ("Amlodipin 5mg", ["07:00"]),
        ("Aspirin 81mg", ["07:00", "19:00"]),
    ]

    body["items"] = [{"drug": "Amlodipin 10mg", "times": ["08:00"]}]
    edited = (await client.put(f"/api/v1/prescriptions/{prescription['id']}", json=body, headers=family.child)).json()
    assert [i["drug"] for i in edited["items"]] == ["Amlodipin 10mg"]

    assert (await client.delete(f"/api/v1/prescriptions/{prescription['id']}", headers=family.child)).status_code == 204
    assert (await client.get("/api/v1/medications", headers=family.parent)).json()["items"] == []
    archived = (await client.get("/api/v1/prescriptions?status=archived", headers=family.child)).json()
    assert len(archived["prescriptions"]) == 1


async def test_prescription_validation(client, family):
    bad_time = {"title": "Đơn", "items": [{"drug": "A", "times": ["25:00"]}]}
    no_items = {"title": "Đơn", "items": []}
    for body in (bad_time, no_items):
        assert (await client.post("/api/v1/prescriptions", json=body, headers=family.child)).status_code == 422
    parent_try = await client.post(
        "/api/v1/prescriptions", json={"title": "Đơn", "items": [{"drug": "A"}]}, headers=family.parent
    )
    assert parent_try.status_code == 403


async def test_report_counts_each_family_once(client, family):
    event = (await client.post("/api/v1/ask", json={"text": SCAM_WITH_NUMBER}, headers=family.parent)).json()
    first = (await client.post(f"/api/v1/events/{event['id']}/report", json={}, headers=family.child)).json()
    kinds = {(i["kind"], i["value"]): i["reports"] for i in first["indicators"]}
    assert kinds[("phone", "0389111222")] == 1
    assert kinds[("bank_account", "190355556666")] == 1
    assert kinds[("url", "congan-xacminh.top")] == 1

    again = (await client.post(f"/api/v1/events/{event['id']}/report", json={}, headers=family.child)).json()
    assert {i["reports"] for i in again["indicators"]} == {1}

    other = await setup_family(client, child_name="Nam")
    other_event = (
        await client.post("/api/v1/ask", json={"text": "Số 0389111222 gọi bảo chuyển tiền gấp"}, headers=other.parent)
    ).json()
    # Số đã bị nhà khác báo: tự động Đỏ dù tin chỉ có ít dấu hiệu.
    assert other_event["risk"] == "red" and "1 gia đình" in other_event["answer"]
    await client.post(f"/api/v1/events/{other_event['id']}/report", json={}, headers=other.child)

    check = (await client.get("/api/v1/scams/check", params={"value": "+84 389 111 222"}, headers=family.child)).json()
    assert check == {**check, "kind": "phone", "value": "0389111222", "reports": 2, "known": True}


async def test_report_of_photo_needs_typed_text(client, family):
    event = (
        await client.post("/api/v1/ask", json={"image_base64": base64.b64encode(JPEG).decode()}, headers=family.parent)
    ).json()
    missing = await client.post(f"/api/v1/events/{event['id']}/report", json={}, headers=family.child)
    assert missing.status_code == 422
    typed = await client.post(
        f"/api/v1/events/{event['id']}/report",
        json={"text": "Bấm link vneid-capnhat.com để cập nhật"},
        headers=family.child,
    )
    assert typed.json()["indicators"] == [{"kind": "url", "value": "vneid-capnhat.com", "reports": 1}]
    assert (await client.get(f"/api/v1/events/{event['id']}", headers=family.child)).json()["reported"] is True


async def test_scam_check_unknown_and_patterns(client, family):
    unknown = (await client.get("/api/v1/scams/check", params={"value": "0909000111"}, headers=family.child)).json()
    assert unknown["known"] is False and unknown["kind"] == "phone"
    gibberish = (await client.get("/api/v1/scams/check", params={"value": "???"}, headers=family.child)).json()
    assert gibberish["kind"] == "unknown"
    patterns = (await client.get("/api/v1/scams/patterns", headers=family.parent)).json()
    assert len(patterns["signs"]) == 6 and any(s["key"] == "police" for s in patterns["scenarios"])


async def test_tts_is_off_by_default(client, family):
    response = await client.post("/api/v1/tts", json={"text": "Chào mẹ"}, headers=family.parent)
    assert response.status_code == 503


def _fake_gemini(calls: list) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path.split("/")[-1])
        if "het-han-muc" in request.url.path:
            return httpx.Response(429, json={"error": "quota"})
        pcm = base64.b64encode(b"\x00\x01" * 2400).decode()
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"inlineData": {"data": pcm}}]}}]})

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_gemini_voice_caches_and_falls_back(client, family, container):
    calls: list = []
    gemini = GeminiVoice("key", ["het-han-muc", "du-phong"], "Charon", _fake_gemini(calls))
    container.voice = VoiceService(natural=gemini)
    first = await client.post("/api/v1/tts", json={"text": "Mẹ ơi"}, headers=family.parent)
    again = await client.post("/api/v1/tts", json={"text": "Mẹ ơi"}, headers=family.parent)
    assert first.status_code == 200 and again.json() == first.json()
    assert first.json()["voice"] == "default" and first.json()["url"] == f"/api/v1/tts/{first.json()['id']}"
    assert calls == ["het-han-muc:generateContent", "du-phong:generateContent"]
    audio = await client.get(first.json()["url"])
    assert audio.status_code == 200 and audio.content[:4] == b"RIFF" and audio.headers["content-type"] == "audio/wav"
    assert (await client.get("/api/v1/tts/khongco")).status_code == 404

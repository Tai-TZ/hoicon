"""Con đề xuất, bố mẹ đồng ý (B7): giọng đọc mới trên máy bố mẹ, nhất là giọng nhân bản, chờ bố mẹ đồng ý."""

from sqlalchemy import select

from src.db.models import AlertDelivery
from tests.services.test_voice import catalog, record_voice, vid, voices  # noqa: F401 - fixture dùng chung

CHILD_VOICE = "/api/v1/family/settings"


async def pushes(container, kind: str) -> list[AlertDelivery]:
    async with container.sessionmaker() as session:
        return list(await session.scalars(select(AlertDelivery).where(AlertDelivery.kind == kind)))


async def reply_voice(client, family) -> str:
    """Giọng máy bố mẹ dùng để đọc một lời nhắn mới của người con."""
    reply = (await client.post("/api/v1/replies", json={"text": "Con về muộn mẹ nhé"}, headers=family.child)).json()
    body = {"source": {"kind": "reply", "id": str(reply["id"])}, "voice": "child"}
    return (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()["voice"]


async def propose_child_voice(client, family, **extra) -> dict:
    body = {"voice": "child", "child_voice_member_id": family.child_member_id, **extra}
    response = await client.patch(CHILD_VOICE, json=body, headers=family.child)
    assert response.status_code == 200, response.text
    return response.json()


async def test_child_voice_waits_for_the_parent_to_agree(client, family, container, voices):  # noqa: F811
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    out = await propose_child_voice(client, family, speech_rate=0.8)
    assert out["settings"]["voice"] == "device" and out["settings"]["speech_rate"] == 0.8  # cài đặt khác: áp dụng ngay
    proposal = out["voice_proposal"]
    assert proposal["proposed_by_name"] == "Tài" and proposal["changes"]["voice"] == "child"
    assert "giọng thật của Tài" in proposal["summary"] and "vẫn đọc bằng giọng máy" in proposal["summary"]
    [push] = await pushes(container, "voice_proposal")
    assert push.member_id == family.parent_member_id and push.title == "Tài muốn đổi giọng đọc" and not push.urgent
    assert await reply_voice(client, family) == "default"

    # Bố mẹ nghe thử bằng đúng giọng đề xuất, rồi đồng ý.
    preview = await client.post("/api/v1/family/voice-proposal/preview", headers=family.parent)
    assert preview.json()["voice"] == "child" and clone.spoken[-1][1] == vid(family, 1)
    child_try = await client.post("/api/v1/family/voice-proposal/approve", headers=family.child)
    assert child_try.status_code == 403
    approved = await client.post("/api/v1/family/voice-proposal/approve", headers=family.parent)
    assert approved.status_code == 200
    assert approved.json()["settings"]["voice"] == "child" and approved.json()["voice_proposal"] is None
    [answer] = await pushes(container, "voice_answer")
    assert answer.member_id == family.child_member_id and answer.title == "Mẹ đồng ý giọng đọc mới"
    assert await reply_voice(client, family) == "child"


async def test_parent_can_keep_the_old_voice(client, family, container, voices):  # noqa: F811
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await propose_child_voice(client, family)
    declined = await client.post("/api/v1/family/voice-proposal/decline", headers=family.parent)
    assert declined.json()["settings"]["voice"] == "device" and declined.json()["voice_proposal"] is None
    [answer] = await pushes(container, "voice_answer")
    assert answer.title == "Mẹ muốn giữ giọng đọc cũ" and answer.data == {"type": "voice_answer", "approved": False}
    nothing = await client.post("/api/v1/family/voice-proposal/approve", headers=family.parent)
    assert nothing.status_code == 409


async def test_safer_changes_apply_at_once_and_drop_the_proposal(client, family, container, voices):  # noqa: F811
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await propose_child_voice(client, family)
    back = await client.patch(CHILD_VOICE, json={"voice": "device"}, headers=family.child)
    assert back.json()["voice_proposal"] is None and back.json()["settings"]["voice"] == "device"
    # Người con tự rút đề xuất.
    await propose_child_voice(client, family)
    withdrawn = await client.delete("/api/v1/family/voice-proposal", headers=family.child)
    assert withdrawn.json()["voice_proposal"] is None


async def test_a_new_recording_needs_agreement_again(client, family, container, voices):  # noqa: F811
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await propose_child_voice(client, family)
    await client.post("/api/v1/family/voice-proposal/approve", headers=family.parent)
    assert await reply_voice(client, family) == "child"

    # Thu lại (hay kẻ gian chiếm tài khoản rồi thu giọng khác): không dùng tới khi bố mẹ nghe và đồng ý.
    await record_voice(client, container, family, clone)
    assert await reply_voice(client, family) == "default"
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    assert "Tài vừa thu giọng" in me["family"]["voice_proposal"]["summary"]
    await client.post("/api/v1/family/voice-proposal/approve", headers=family.parent)
    assert await reply_voice(client, family) == "child"


async def test_deleting_the_voice_drops_the_proposal(client, family, container, voices):  # noqa: F811
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await propose_child_voice(client, family)
    await client.delete("/api/v1/voice/profile", headers=family.child)
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    assert me["family"]["voice_proposal"] is None


async def test_another_natural_voice_is_a_proposal_too(client, family, container, catalog):  # noqa: F811
    out = await client.patch(CHILD_VOICE, json={"voice": "natural", "natural_voice": "Mai Anh"}, headers=family.child)
    assert out.json()["settings"]["voice"] == "device"
    assert "giọng đọc tự nhiên mới" in out.json()["voice_proposal"]["summary"]
    preview = await client.post("/api/v1/family/voice-proposal/preview", headers=family.parent)
    assert preview.json()["voice"] == "default" and catalog.spoken[-1][1] == "Mai Anh"
    approved = await client.post("/api/v1/family/voice-proposal/approve", headers=family.parent)
    assert approved.json()["settings"]["voice"] == "natural"
    assert approved.json()["settings"]["natural_voice"] == "Mai Anh"

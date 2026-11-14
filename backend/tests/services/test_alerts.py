"""Vòng gửi cảnh báo: push, thử lại, máy đã gỡ app, nhắc lại khi chưa ai xem, dọn ảnh quá hạn."""

import base64
from datetime import timedelta

import httpx
import pytest_asyncio
from sqlalchemy import select, update

from src.core.clock import utcnow
from src.db.models import AlertDelivery, Device, Event
from src.services.push import EXPO_PUSH_URL, ExpoPushClient, PushError, PushMessage, PushTicket
from tests.api.test_ask import POLICE_SCAM
from tests.conftest import JPEG, register_push, setup_family


@pytest_asyncio.fixture
async def family(client, container):
    ctx = await setup_family(client)
    # Gửi xong thông báo "máy mới vào gia đình" lúc ghép máy (máy con chưa có token nên bỏ qua),
    # để mỗi test chỉ thấy thông báo của chính nó.
    await container.dispatcher.run_once()
    return ctx


async def ask_scam(client, family) -> dict:
    return (await client.post("/api/v1/ask", json={"text": POLICE_SCAM}, headers=family.parent)).json()


async def event_status(client, family, event_id) -> str:
    return (await client.get(f"/api/v1/events/{event_id}", headers=family.parent)).json()["alert_status"]


async def test_red_alert_is_pushed_time_sensitive(client, family, container, push):
    await register_push(client, family.child)
    event = await ask_scam(client, family)
    assert await container.dispatcher.run_once() == 1
    assert len(push.sent) == 1
    message = push.sent[0]
    assert message.to == "ExponentPushToken[abc]" and message.urgent
    assert message.payload()["interruptionLevel"] == "time-sensitive"
    assert message.data == {"type": "alert", "event_id": event["id"]}
    assert await event_status(client, family, event["id"]) == "delivered"


async def test_child_without_push_token_means_parent_is_told_to_call(client, family, container, push):
    event = await ask_scam(client, family)
    await container.dispatcher.run_once()
    assert push.sent == []
    assert await event_status(client, family, event["id"]) == "failed"


async def test_temporary_push_failure_is_retried(client, family, container, push):
    await register_push(client, family.child)
    event = await ask_scam(client, family)
    push.error = PushError("Expo trả HTTP 503", retryable=True)
    await container.dispatcher.run_once()
    assert await event_status(client, family, event["id"]) == "pending"

    push.error = None
    await container.dispatcher.run_once(now=utcnow() + timedelta(minutes=1))
    assert len(push.sent) == 1 and await event_status(client, family, event["id"]) == "delivered"


async def test_uninstalled_app_token_is_dropped(client, family, container, push):
    await register_push(client, family.child)
    push.ticket = PushTicket(ok=False, error="DeviceNotRegistered", message="gone")
    event = await ask_scam(client, family)
    await container.dispatcher.run_once()
    async with container.sessionmaker() as session:
        tokens = (await session.scalars(select(Device.push_token))).all()
    assert tokens == [None, None]
    assert await event_status(client, family, event["id"]) == "failed"


async def test_unseen_red_alert_is_escalated_once(client, family, container, push):
    await register_push(client, family.child)
    event = await ask_scam(client, family)
    await container.dispatcher.run_once()
    later = utcnow() + timedelta(minutes=container.settings.escalate_after_minutes + 1)
    await container.dispatcher.run_once(now=later)
    await container.dispatcher.run_once(now=later + timedelta(minutes=30))
    kinds = [m.data["type"] for m in push.sent]
    assert kinds == ["alert", "escalation"]
    assert "vẫn đang chờ" in push.sent[1].title
    assert await event_status(client, family, event["id"]) == "delivered"


async def test_seen_alert_is_not_escalated(client, family, container, push):
    await register_push(client, family.child)
    event = await ask_scam(client, family)
    await container.dispatcher.run_once()
    await client.post(f"/api/v1/events/{event['id']}/seen", headers=family.child)
    await container.dispatcher.run_once(now=utcnow() + timedelta(hours=1))
    assert [m.data["type"] for m in push.sent] == ["alert"]


async def test_reply_is_pushed_to_parent(client, family, container, push):
    await register_push(client, family.parent, "ExponentPushToken[parent]")
    await client.post("/api/v1/replies", json={"text": "Mẹ chờ chút, con gọi ngay"}, headers=family.child)
    await container.dispatcher.run_once()
    assert [(m.to, m.body, m.data["type"]) for m in push.sent] == [
        ("ExponentPushToken[parent]", "Mẹ chờ chút, con gọi ngay", "reply")
    ]


async def test_old_photos_are_deleted(client, family, container, settings):
    event = (
        await client.post("/api/v1/ask", json={"image_base64": base64.b64encode(JPEG).decode()}, headers=family.parent)
    ).json()
    async with container.sessionmaker() as session:
        await session.execute(
            update(Event).values(created_at=utcnow() - timedelta(days=settings.image_retention_days + 1))
        )
        await session.commit()
    await container.dispatcher.maintenance()
    assert list(settings.storage_path.rglob("*.bin")) == []
    after = (await client.get(f"/api/v1/events/{event['id']}", headers=family.child)).json()
    assert after["image_url"] is None


async def test_expo_client_payload_and_errors():
    seen: list = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        body = request.read()
        if b"boom" in body:
            return httpx.Response(503)
        return httpx.Response(
            200,
            json={
                "data": [{"status": "ok", "id": "1"}, {"status": "error", "details": {"error": "DeviceNotRegistered"}}]
            },
        )

    client = ExpoPushClient("expo-token", client=httpx.AsyncClient(transport=httpx.MockTransport(handler)))
    tickets = await client.send(
        [PushMessage("ExponentPushToken[a]", "t", "b"), PushMessage("ExponentPushToken[b]", "t", "b", urgent=True)]
    )
    assert [t.ok for t in tickets] == [True, False] and tickets[1].device_gone
    assert str(seen[0].url) == EXPO_PUSH_URL and seen[0].headers["authorization"] == "Bearer expo-token"

    try:
        await client.send([PushMessage("ExponentPushToken[a]", "boom", "b")])
    except PushError as e:
        assert e.retryable
    else:
        raise AssertionError("cần ném PushError")


async def test_deliveries_survive_restart(client, family, container, settings, push):
    """Cảnh báo nằm trong bảng: tiến trình khác (sau khi khởi động lại) vẫn gửi được."""
    await register_push(client, family.child)
    await ask_scam(client, family)
    from src.container import build_container

    restarted = build_container(settings, push=push)
    try:
        assert await restarted.dispatcher.run_once() == 1
    finally:
        await restarted.close()
    async with container.sessionmaker() as session:
        statuses = (await session.scalars(select(AlertDelivery.status).where(AlertDelivery.kind == "alert"))).all()
    assert statuses == ["sent"]

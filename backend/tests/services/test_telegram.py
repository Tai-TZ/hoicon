"""Telegram theo từng người con: nối bằng mã, nhận cảnh báo, trả lời đúng gia đình."""

import json

import httpx
import pytest_asyncio

from src.container import build_container
from src.db.base import Base
from src.main import create_app
from tests.api.test_ask import POLICE_SCAM
from tests.conftest import setup_family

CHAT = 777


class FakeTelegramApi:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict]] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        method = request.url.path.rsplit("/", 1)[-1]
        body = json.loads(request.content) if request.headers.get("content-type") == "application/json" else {}
        self.calls.append((method, body))
        return httpx.Response(200, json={"ok": True, "result": []})


@pytest_asyncio.fixture
async def tg(settings, push):
    settings.telegram_bot_token = "123:abc"
    settings.telegram_bot_username = "HoiConBot"
    api = FakeTelegramApi()
    container = build_container(
        settings, push=push, telegram_client=httpx.AsyncClient(transport=httpx.MockTransport(api.handler))
    )
    async with container.engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    client = httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app(settings, container)), base_url="http://t")
    yield client, container, api
    await client.aclose()
    await container.close()


async def link(client, container, headers, chat_id: int = CHAT) -> None:
    url = (await client.post("/api/v1/telegram/link", headers=headers)).json()["url"]
    assert url.startswith("https://t.me/HoiConBot?start=")
    code = url.rsplit("=", 1)[1]
    await container.telegram.handle_update({"message": {"chat": {"id": chat_id}, "text": f"/start {code}"}})


async def test_link_alert_and_button_reply(tg):
    client, container, api = tg
    family = await setup_family(client)
    await link(client, container, family.child)
    assert "Đã nối Telegram cho Tài" in api.calls[-1][1]["text"]
    me = (await client.get("/api/v1/me", headers=family.child)).json()
    assert me["member"]["telegram_linked"] is True

    event = (await client.post("/api/v1/ask", json={"text": POLICE_SCAM}, headers=family.parent)).json()
    await container.dispatcher.run_once()
    sent = [body for method, body in api.calls if method == "sendMessage" and "Hỏi Con báo" in body.get("text", "")]
    assert len(sent) == 1 and sent[0]["chat_id"] == CHAT
    buttons = [row[0]["text"] for row in sent[0]["reply_markup"]["inline_keyboard"]]
    assert buttons[0] == "Con ổn, mẹ đừng chuyển tiền"
    assert (await client.get(f"/api/v1/events/{event['id']}", headers=family.parent)).json()[
        "alert_status"
    ] == "delivered"

    await container.telegram.handle_update(
        {"callback_query": {"id": "q1", "data": f"r:{event['id']}:safe", "message": {"chat": {"id": CHAT}}}}
    )
    replies = (await client.get("/api/v1/replies", headers=family.parent)).json()["replies"]
    assert [(r["event_id"], r["text"]) for r in replies] == [(event["id"], "Con ổn, mẹ đừng chuyển tiền")]


async def test_wrong_code_and_unlinked_chat_are_ignored(tg):
    client, container, api = tg
    family = await setup_family(client)
    await container.telegram.handle_update({"message": {"chat": {"id": CHAT}, "text": "/start 000000"}})
    assert "không đúng" in api.calls[-1][1]["text"]
    await container.telegram.handle_update({"message": {"chat": {"id": 999}, "text": "Con đây"}})
    assert (await client.get("/api/v1/replies", headers=family.parent)).json()["replies"] == []


async def test_button_for_another_familys_event_is_rejected(tg):
    client, container, _api = tg
    ours = await setup_family(client)
    theirs = await setup_family(client, child_name="Nam")
    await link(client, container, ours.child)
    their_event = (await client.post("/api/v1/ask", json={"text": POLICE_SCAM}, headers=theirs.parent)).json()

    await container.telegram.handle_update(
        {"callback_query": {"id": "q1", "data": f"r:{their_event['id']}:ok", "message": {"chat": {"id": CHAT}}}}
    )
    assert (await client.get("/api/v1/replies", headers=theirs.parent)).json()["replies"] == []


async def test_free_text_reply_goes_to_latest_question(tg):
    client, container, _api = tg
    family = await setup_family(client)
    await link(client, container, family.child)
    event = (await client.post("/api/v1/ask", json={"text": "Hôm nay thứ mấy"}, headers=family.parent)).json()
    await container.telegram.handle_update({"message": {"chat": {"id": CHAT}, "text": "Thứ Bảy mẹ ạ"}})
    replies = (await client.get("/api/v1/replies", headers=family.parent)).json()["replies"]
    assert [(r["event_id"], r["text"]) for r in replies] == [(event["id"], "Thứ Bảy mẹ ạ")]


async def test_link_needs_bot_configured(client, family):
    assert (await client.post("/api/v1/telegram/link", headers=family.child)).status_code == 503

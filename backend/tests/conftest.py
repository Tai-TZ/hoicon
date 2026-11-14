"""Mỗi test chạy trên một cơ sở dữ liệu SQLite riêng trong thư mục tạm. Không gọi dịch vụ bên ngoài nào:
push, Telegram và LLM đều là bản giả."""

from dataclasses import dataclass

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from src.container import build_container
from src.core.config import Settings
from src.db.base import Base
from src.main import create_app
from src.services.push import PushMessage, PushTicket

TEST_SECRET = "test-secret-key-that-is-long-enough-0123456789"
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


class FakePush:
    """Thay Expo Push: ghi lại tin đã gửi; có thể cho lỗi hoặc trả vé lỗi theo ý test."""

    def __init__(self) -> None:
        self.sent: list[PushMessage] = []
        self.error: Exception | None = None
        self.ticket = PushTicket(ok=True)

    async def send(self, messages: list[PushMessage]) -> list[PushTicket]:
        if self.error:
            raise self.error
        self.sent.extend(messages)
        return [self.ticket for _ in messages]


def pytest_addoption(parser: pytest.Parser) -> None:
    # Mặc định chạy trên SQLite. CI chạy thêm một lượt trên Postgres thật:
    #   pytest --database-url postgresql+asyncpg://user:pass@localhost:5432/hoicon_test
    parser.addoption("--database-url", default=None, help="Chạy test trên cơ sở dữ liệu này thay cho SQLite")


@pytest.fixture
def settings(tmp_path, request) -> Settings:
    database_url = request.config.getoption("--database-url") or f"sqlite+aiosqlite:///{tmp_path / 'test.db'}"
    return Settings(
        _env_file=None,
        app_env="test",
        secret_key=TEST_SECRET,
        database_url=database_url,
        storage_dir=str(tmp_path / "files"),
        run_worker=False,
        analyzer="rules",
    )


@pytest.fixture
def push() -> FakePush:
    return FakePush()


@pytest_asyncio.fixture
async def container(settings, push):
    built = build_container(settings, push=push)
    async with built.engine.begin() as connection:
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)
    yield built
    await built.close()


@pytest_asyncio.fixture
async def client(settings, container):
    app = create_app(settings, container)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@dataclass
class FamilyCtx:
    child: dict[str, str]
    parent: dict[str, str]
    child_member_id: str
    parent_member_id: str
    family_id: str


async def create_family(client: AsyncClient, **overrides) -> dict:
    body = {
        "child_name": "Tài",
        "parent_title": "mẹ",
        "parent_name": "Lan",
        "child_phone": "0912 345 678",
        "parent_phone": "+84987654321",
        "platform": "ios",
        "accept_privacy": True,
        **overrides,
    }
    response = await client.post("/api/v1/families", json=body)
    assert response.status_code == 201, response.text
    return response.json()


async def pair(client: AsyncClient, child_headers: dict[str, str], member_id: str) -> dict:
    code = (await client.post("/api/v1/pairing-codes", json={"member_id": member_id}, headers=child_headers)).json()
    response = await client.post("/api/v1/pair", json={"code": code["code"], "platform": "android"})
    assert response.status_code == 200, response.text
    return response.json()


async def setup_family(client: AsyncClient, **overrides) -> FamilyCtx:
    created = await create_family(client, **overrides)
    child = bearer(created["token"])
    me = (await client.get("/api/v1/me", headers=child)).json()
    parent_member = next(m for m in me["members"] if m["role"] == "parent")
    paired = await pair(client, child, parent_member["id"])
    return FamilyCtx(
        child, bearer(paired["token"]), created["member"]["id"], parent_member["id"], created["family"]["id"]
    )


@pytest_asyncio.fixture
async def family(client) -> FamilyCtx:
    return await setup_family(client)


async def register_push(client: AsyncClient, headers: dict[str, str], token: str = "ExponentPushToken[abc]") -> None:
    response = await client.put("/api/v1/devices/me/push-token", json={"push_token": token}, headers=headers)
    assert response.status_code == 204, response.text

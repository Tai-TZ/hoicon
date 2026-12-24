"""Cách gọi riêng từng người: nhà có cả bố và mẹ thì máy của bố gọi "bố", tin về bố ghi "bố", chuyện chung ghi "bố mẹ"."""

import uuid
from types import SimpleNamespace

import pytest

from src.core.clock import utcnow
from src.db.models import Family, Member
from src.services.care import build_digest, vietnam_day
from src.services.families import titles_for
from src.services.family_info import FamilyContext, Profile, context_lines
from src.services.titles import Titles, rename_bare, title_in_name, together
from tests.api.test_ask import POLICE_SCAM, ask, deliveries
from tests.conftest import bearer, pair

ALLERGY = "Tôi bị dị ứng thuốc gì?"


async def add_parent(client, family, **body) -> dict:
    response = await client.post("/api/v1/members", json={"role": "parent", **body}, headers=family.child)
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
async def dad(client, family):
    """Gia đình gọi "mẹ" (Lan), thêm bố đã có máy."""
    member = await add_parent(client, family, display_name="Bố", phone="0977000222")
    session = await pair(client, family.child, member["id"])
    return SimpleNamespace(id=member["id"], headers=bearer(session["token"]), title=member["title"])


def test_titles_for_several_people():
    assert together(["mẹ"]) == "mẹ" and together(["mẹ", "mẹ"]) == "mẹ"
    assert together(["mẹ", "bố"]) == together(["bố", "mẹ"]) == "bố mẹ"
    assert together(["bà", "ông"]) == "ông bà" and together(["mẹ", "ông"]) == "mẹ và ông"
    assert title_in_name("Ông Tư") == "ông" and title_in_name("Lan") is None and title_in_name("") is None
    assert rename_bare("Mẹ", "bà") == "Bà" and rename_bare("mẹ", "bà") == "bà" and rename_bare("Lan", "bà") == "Lan"
    assert titles_for(Family(parent_title="mẹ", child_title="con"), []).parent == "mẹ"


async def test_each_parent_is_addressed_by_their_own_title(client, family, dad, container):
    assert dad.title == "bố"  # lấy từ tên, app bản cũ chưa có ô chọn cách gọi
    his = await ask(client, dad.headers, text=POLICE_SCAM)
    hers = await ask(client, family.parent, text=POLICE_SCAM)
    assert "Bố đừng làm theo" in his["answer"] and "ẹ đừng" not in his["answer"]
    assert "Mẹ đừng làm theo" in hers["answer"]
    first, second = [d for d in await deliveries(container) if d.kind == "alert"]
    assert first.title == "Cảnh báo khẩn từ máy của bố" and first.body.startswith("Bố nhận tin nghi lừa đảo")
    assert second.title == "Cảnh báo khẩn từ máy của mẹ"


async def test_health_messages_name_the_right_parent(client, family, dad, container):
    await client.post("/api/v1/checkins", json={"status": "unwell"}, headers=dad.headers)
    reading = {"reading": {"systolic": 190, "diastolic": 100}, "client_request_id": uuid.uuid4().hex}
    await client.post("/api/v1/blood-pressure", json=reading, headers=dad.headers)
    checkin, pressure = await deliveries(container)
    assert checkin.title == "Bố báo không khoẻ"
    assert pressure.title == "Bố vừa đo huyết áp rất cao" and "đã nhắc bố ngồi nghỉ" in pressure.body


async def test_family_wide_messages_say_both(client, family, dad, container):
    await ask(client, dad.headers, text="mấy giờ rồi")
    async with container.sessionmaker() as session:
        digest = await build_digest(session, await session.get(Family, family.family_id), vietnam_day(utcnow()))
    assert digest.text.startswith("Hôm nay bố mẹ hỏi 1 câu")


async def test_child_sets_and_clears_a_title(client, family, dad):
    url = f"/api/v1/members/{family.parent_member_id}"
    changed = (await client.patch(url, json={"title": "bà"}, headers=family.child)).json()
    assert changed["title"] == "bà" and changed["display_name"] == "Lan"
    # Đổi việc khác thì cách gọi giữ nguyên; gửi null thì về cách gọi chung.
    assert (await client.patch(url, json={"phone": None}, headers=family.child)).json()["title"] == "bà"
    assert (await client.patch(url, json={"title": None}, headers=family.child)).json()["title"] is None
    assert (await client.patch(url, json={"title": "cô"}, headers=family.child)).status_code == 422
    # Tên chỉ là cách gọi thì đổi theo, để máy con không ghi "Bố" cho người giờ gọi là ông.
    grandpa = await client.patch(f"/api/v1/members/{dad.id}", json={"title": "ông"}, headers=family.child)
    assert grandpa.json()["display_name"] == "Ông"
    # Người con không có cách gọi này.
    mine = await client.patch(f"/api/v1/members/{family.child_member_id}", json={"title": "bố"}, headers=family.child)
    assert mine.json()["title"] is None


async def test_common_title_keeps_personal_ones(client, family, dad):
    await client.patch("/api/v1/family", json={"parent_title": "bà"}, headers=family.child)
    members = (await client.get("/api/v1/me", headers=family.child)).json()["members"]
    assert next(m for m in members if m["id"] == dad.id)["title"] == "bố"


async def test_single_parent_follows_the_common_title(client, family):
    """App bản cũ chỉ đổi được cách gọi chung: nhà một người thì phải có tác dụng ngay."""
    url = f"/api/v1/members/{family.parent_member_id}"
    await client.patch(url, json={"title": "bà", "display_name": "Mẹ"}, headers=family.child)
    await client.patch("/api/v1/family", json={"parent_title": "bố"}, headers=family.child)
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    assert me["member"]["title"] is None and me["member"]["display_name"] == "Bố"


async def test_health_profile_is_never_read_out_as_someone_elses(client, family, dad):
    url = f"/api/v1/members/{dad.id}/profile"
    await client.put(url, json={"allergies": "Penicillin", "address": "Số 5 Láng Hạ"}, headers=family.child)
    # Hồ sơ của mẹ chưa ghi dị ứng: không được trả lời bằng dị ứng của bố.
    hers = await ask(client, family.parent, text=ALLERGY)
    assert "Penicillin" not in hers["answer"] and hers["needs_review"]
    assert "Theo hồ sơ con đã ghi: Penicillin." in (await ask(client, dad.headers, text=ALLERGY))["answer"]
    about_him = await ask(client, family.parent, text="Bố dị ứng thuốc gì?")
    assert "Theo hồ sơ của Bố con đã ghi: Penicillin." in about_him["answer"]
    # Địa chỉ nhà là chung.
    assert "Số 5 Láng Hạ" in (await ask(client, family.parent, text="Địa chỉ nhà mình là gì?"))["answer"]


def test_assistant_is_told_whose_profile_it_reads():
    lan, tam = (Member(id=i, role="parent", display_name=n) for i, n in (("lan", "Lan"), ("tam", "Tâm")))
    profiles = {"lan": Profile(allergies="Aspirin"), "tam": Profile(allergies="Penicillin")}
    context = FamilyContext(lan, [lan, tam], [], profiles, [], {"lan": "mẹ", "tam": "bố"})
    assert context_lines(context, Titles("mẹ", "con", "Hùng")) == [
        "- Hồ sơ Lan (người đang hỏi): dị ứng: Aspirin",
        "- Hồ sơ Tâm (bố): dị ứng: Penicillin",
    ]

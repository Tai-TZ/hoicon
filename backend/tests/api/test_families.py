import base64
from datetime import timedelta

from sqlalchemy import select, update

from src.core.clock import utcnow
from src.db.models import Device, Event, PairingCode
from tests.conftest import JPEG, bearer, create_family, pair, register_push, setup_family


async def test_child_creates_family_and_parent_member_waits_for_pairing(client):
    created = await create_family(client)
    assert created["member"]["role"] == "child"
    assert created["member"]["phone"] == "0912345678"
    assert created["family"]["parent_title"] == "mẹ"
    me = (await client.get("/api/v1/me", headers=bearer(created["token"]))).json()
    parent = next(m for m in me["members"] if m["role"] == "parent")
    assert parent["display_name"] == "Lan" and parent["phone"] == "0987654321" and parent["has_device"] is False


async def test_create_family_requires_privacy_consent_and_valid_phone(client):
    base = {"child_name": "Tài", "parent_title": "mẹ", "platform": "ios"}
    no_consent = await client.post("/api/v1/families", json={**base, "accept_privacy": False})
    assert no_consent.status_code == 422
    assert no_consent.json() == {"detail": "Cần đồng ý với chính sách quyền riêng tư"}
    bad_phone = await client.post("/api/v1/families", json={**base, "accept_privacy": True, "child_phone": "12345"})
    assert bad_phone.json()["detail"] == "Số điện thoại chưa đúng, ví dụ 0912345678"
    bad_title = await client.post("/api/v1/families", json={**base, "accept_privacy": True, "parent_title": "dì"})
    assert (
        bad_title.status_code == 422 and bad_title.json()["detail"] == "Thông tin gửi lên chưa đúng, kiểm tra lại nhé."
    )


async def test_parent_pairs_with_one_time_code(client, family):
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    assert me["member"]["role"] == "parent" and me["member"]["id"] == family.parent_member_id
    assert next(m for m in me["members"] if m["role"] == "parent")["has_device"] is True


async def test_pairing_code_is_single_use(client):
    created = await create_family(client)
    child = bearer(created["token"])
    me = (await client.get("/api/v1/me", headers=child)).json()
    parent_id = next(m["id"] for m in me["members"] if m["role"] == "parent")
    code = (await client.post("/api/v1/pairing-codes", json={"member_id": parent_id}, headers=child)).json()["code"]
    assert (await client.post("/api/v1/pair", json={"code": code})).status_code == 200
    reused = await client.post("/api/v1/pair", json={"code": code})
    assert reused.status_code == 400 and "Mã chưa đúng" in reused.json()["detail"]


async def test_new_code_cancels_previous_one(client):
    created = await create_family(client)
    child = bearer(created["token"])
    me = (await client.get("/api/v1/me", headers=child)).json()
    parent_id = next(m["id"] for m in me["members"] if m["role"] == "parent")
    first = (await client.post("/api/v1/pairing-codes", json={"member_id": parent_id}, headers=child)).json()["code"]
    second = (await client.post("/api/v1/pairing-codes", json={"member_id": parent_id}, headers=child)).json()["code"]
    if first != second:
        assert (await client.post("/api/v1/pair", json={"code": first})).status_code == 400
    assert (await client.post("/api/v1/pair", json={"code": second})).status_code == 200


async def test_expired_pairing_code_is_rejected(client, container):
    created = await create_family(client)
    child = bearer(created["token"])
    me = (await client.get("/api/v1/me", headers=child)).json()
    parent_id = next(m["id"] for m in me["members"] if m["role"] == "parent")
    code = (await client.post("/api/v1/pairing-codes", json={"member_id": parent_id}, headers=child)).json()["code"]
    async with container.sessionmaker() as session:
        await session.execute(update(PairingCode).values(expires_at=utcnow() - timedelta(minutes=1)))
        await session.commit()
    assert (await client.post("/api/v1/pair", json={"code": code})).status_code == 400


async def test_pairing_codes_are_stored_hashed(client, container):
    created = await create_family(client)
    child = bearer(created["token"])
    member_id = created["member"]["id"]
    code = (await client.post("/api/v1/pairing-codes", json={"member_id": member_id}, headers=child)).json()["code"]
    async with container.sessionmaker() as session:
        stored = (await session.scalars(select(PairingCode.code_hash))).all()
        tokens = (await session.scalars(select(Device.token_hash))).all()
    assert code not in stored and len(stored[0]) == 64
    assert created["token"] not in tokens


async def test_guessing_codes_is_rate_limited(client):
    statuses = [(await client.post("/api/v1/pair", json={"code": f"{n:06d}"})).status_code for n in range(11)]
    assert statuses[:10] == [400] * 10
    assert statuses[10] == 429


async def test_only_children_manage_the_family(client, family):
    parent_tries = [
        await client.patch("/api/v1/family", json={"parent_title": "bà"}, headers=family.parent),
        await client.post("/api/v1/members", json={"role": "child", "display_name": "Hoa"}, headers=family.parent),
        await client.post("/api/v1/pairing-codes", json={"member_id": family.parent_member_id}, headers=family.parent),
        await client.delete("/api/v1/family", headers=family.parent),
    ]
    assert [r.status_code for r in parent_tries] == [403, 403, 403, 403]


async def test_child_updates_titles_and_members(client, family):
    updated = await client.patch(
        "/api/v1/family", json={"parent_title": "bố", "child_title": "cháu"}, headers=family.child
    )
    assert updated.json()["parent_title"] == "bố" and updated.json()["child_title"] == "cháu"

    sister = await client.post(
        "/api/v1/members", json={"role": "child", "display_name": "Hoa", "phone": "0901234567"}, headers=family.child
    )
    assert sister.status_code == 201
    renamed = await client.patch(
        f"/api/v1/members/{family.parent_member_id}", json={"phone": None}, headers=family.child
    )
    assert renamed.json()["phone"] is None and renamed.json()["display_name"] == "Lan"

    assert (await client.delete(f"/api/v1/members/{sister.json()['id']}", headers=family.child)).status_code == 204


async def test_parent_can_edit_self_but_not_others(client, family):
    own = await client.patch(
        f"/api/v1/members/{family.parent_member_id}", json={"display_name": "Bà Lan"}, headers=family.parent
    )
    assert own.status_code == 200
    other = await client.patch(
        f"/api/v1/members/{family.child_member_id}", json={"display_name": "X"}, headers=family.parent
    )
    assert other.status_code == 403


async def test_last_child_cannot_be_removed(client, family):
    response = await client.delete(f"/api/v1/members/{family.child_member_id}", headers=family.child)
    assert response.status_code == 409


async def test_sign_out_revokes_the_token(client, family):
    assert (await client.delete("/api/v1/devices/me", headers=family.parent)).status_code == 204
    assert (await client.get("/api/v1/me", headers=family.parent)).status_code == 401
    assert (await client.get("/api/v1/me", headers=family.child)).status_code == 200


async def test_push_token_must_look_like_an_expo_token(client, family):
    ok = await client.put(
        "/api/v1/devices/me/push-token", json={"push_token": "ExponentPushToken[x1]"}, headers=family.child
    )
    bad = await client.put("/api/v1/devices/me/push-token", json={"push_token": "http://evil"}, headers=family.child)
    assert ok.status_code == 204 and bad.status_code == 422


async def test_delete_family_removes_everything(client, family, container, settings):
    asked = (
        await client.post("/api/v1/ask", json={"image_base64": base64.b64encode(JPEG).decode()}, headers=family.parent)
    ).json()
    files_before = list(settings.storage_path.rglob("*.bin"))
    assert files_before

    assert (await client.delete("/api/v1/family", headers=family.child)).status_code == 204
    assert (await client.get("/api/v1/me", headers=family.child)).status_code == 401
    assert (await client.get("/api/v1/me", headers=family.parent)).status_code == 401
    async with container.sessionmaker() as session:
        assert await session.get(Event, asked["id"]) is None
        assert (await session.scalars(select(Device))).all() == []
    assert list(settings.storage_path.rglob("*.bin")) == []


async def test_families_are_isolated(client, family):
    other = await setup_family(client, child_name="Nam", parent_title="bố")
    me = (await client.get("/api/v1/me", headers=other.child)).json()
    assert {m["display_name"] for m in me["members"]} == {"Nam", "Lan"}
    assert family.family_id != other.family_id
    # Không sửa, không tạo mã được cho thành viên nhà khác.
    assert (
        await client.patch(
            f"/api/v1/members/{family.parent_member_id}", json={"display_name": "x"}, headers=other.child
        )
    ).status_code == 404
    stolen = await client.post(
        "/api/v1/pairing-codes", json={"member_id": family.parent_member_id}, headers=other.child
    )
    assert stolen.status_code == 404


async def test_pair_helper_gives_member_session(client):
    created = await create_family(client)
    child = bearer(created["token"])
    second_device = await pair(client, child, created["member"]["id"])
    assert second_device["member"]["id"] == created["member"]["id"]


async def test_correct_codes_from_one_wifi_are_not_limited(client):
    """Buổi hướng dẫn ở câu lạc bộ: nhiều gia đình ghép máy cùng một IP."""
    for n in range(12):
        await setup_family(client, child_name=f"Con {n}")


async def test_children_are_told_when_a_device_joins(client, family, container, push):
    await register_push(client, family.child)
    await container.dispatcher.run_once()
    assert [(m.title, m.data["type"]) for m in push.sent] == [("Có máy mới vào gia đình", "device")]
    assert "Máy của mẹ vừa vào Hỏi Con" in push.sent[0].body

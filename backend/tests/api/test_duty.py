"""Phân công giữa các con (B5): người trực, "Tôi nhận việc này", chuyển người tiếp theo khi chưa ai xem."""

from datetime import timedelta

from sqlalchemy import select, update

from src.core.clock import utcnow
from src.db.models import AlertDelivery, Member
from src.db.models import AlertDelivery as Delivery
from src.services import duty
from src.services.settings import FamilySettings
from tests.api.test_ask import POLICE_SCAM
from tests.conftest import pair, register_push

UNSURE = "Mẹ nhận được giấy báo này không hiểu, con xem giúp mẹ"


async def add_child(client, family, name: str) -> tuple[str, dict]:
    created = await client.post("/api/v1/members", json={"role": "child", "display_name": name}, headers=family.child)
    member_id = created.json()["id"]
    device = await pair(client, family.child, member_id)
    headers = {"Authorization": f"Bearer {device['token']}"}
    await register_push(client, headers, f"ExponentPushToken[{name}]")
    return member_id, headers


async def setup(client, family, **settings) -> tuple[str, dict]:
    await register_push(client, family.child, "ExponentPushToken[tai]")
    hoa_id, hoa = await add_child(client, family, "Hoa")
    body = {"duty_enabled": True, "duty_order": [family.child_member_id, hoa_id], **settings}
    assert (await client.patch("/api/v1/family/settings", json=body, headers=family.child)).status_code == 200
    return hoa_id, hoa


async def alerts(container, event_id: str, kind: str = "alert") -> list[Delivery]:
    async with container.sessionmaker() as session:
        query = select(AlertDelivery).where(AlertDelivery.event_id == event_id, AlertDelivery.kind == kind)
        return list(await session.scalars(query.order_by(AlertDelivery.id)))


async def ask(client, family, text: str) -> dict:
    response = await client.post("/api/v1/ask", json={"text": text}, headers=family.parent)
    assert response.status_code == 200, response.text
    return response.json()


async def test_unsure_questions_go_to_the_child_on_duty_then_the_next(client, family, container):
    hoa_id, _hoa = await setup(client, family, handoff_minutes=15)
    event = await ask(client, family, UNSURE)
    assert event["needs_review"] and event["risk"] != "red"
    await container.dispatcher.run_once()
    first = await alerts(container, event["id"])
    assert [d.member_id for d in first] == [family.child_member_id] and first[0].status == "sent"

    # Thang trên máy bố mẹ: Tài đã được báo, Hoa chờ tới lượt.
    shown = (await client.get(f"/api/v1/events/{event['id']}", headers=family.parent)).json()
    steps = shown["progress"]["children"]
    assert [(s["name"], s["status"]) for s in steps] == [("Tài", "sent"), ("Hoa", "waiting")]
    assert steps[1]["at"] is not None

    # Chưa quá 15 phút: chưa chuyển. Quá 15 phút chưa ai xem: chuyển cho Hoa.
    await container.dispatcher.run_once(utcnow() + timedelta(minutes=10))
    assert len(await alerts(container, event["id"])) == 1
    await container.dispatcher.run_once(utcnow() + timedelta(minutes=16))
    handed = await alerts(container, event["id"])
    assert [d.member_id for d in handed] == [family.child_member_id, hoa_id]
    assert "Chuyển tới bạn vì Tài chưa xem." in handed[1].body
    # Hết người: thôi chuyển.
    await container.dispatcher.run_once(utcnow() + timedelta(hours=2))
    assert len(await alerts(container, event["id"])) == 2


async def test_seeing_or_claiming_stops_the_hand_off(client, family, container):
    await setup(client, family)
    seen = await ask(client, family, UNSURE)
    await container.dispatcher.run_once()
    await client.post(f"/api/v1/events/{seen['id']}/seen", headers=family.child)
    await container.dispatcher.run_once(utcnow() + timedelta(hours=1))
    assert len(await alerts(container, seen["id"])) == 1


async def test_red_still_goes_to_everyone_at_once(client, family, container):
    hoa_id, _ = await setup(client, family)
    event = await ask(client, family, POLICE_SCAM)
    assert event["risk"] == "red"
    await container.dispatcher.run_once()
    assert {d.member_id for d in await alerts(container, event["id"])} == {family.child_member_id, hoa_id}


async def test_claiming_tells_the_others_and_blocks_a_second_claim(client, family, container):
    hoa_id, hoa = await setup(client, family)
    event = await ask(client, family, POLICE_SCAM)
    await container.dispatcher.run_once()
    claimed = await client.post(f"/api/v1/events/{event['id']}/claim", headers=hoa)
    assert claimed.status_code == 200
    body = claimed.json()
    assert body["claimed_by"] == "Hoa" and body["claimed_by_id"] == hoa_id and body["seen_by"] == "Hoa"
    [note] = await alerts(container, event["id"], "claim")
    assert note.member_id == family.child_member_id and note.title == "Hoa đã nhận việc mẹ nhờ"
    second = await client.post(f"/api/v1/events/{event['id']}/claim", headers=family.child)
    assert second.status_code == 409 and "Hoa đã nhận" in second.json()["detail"]
    parent_view = (await client.get(f"/api/v1/events/{event['id']}", headers=family.parent)).json()
    assert parent_view["progress"]["claimed_by"] == "Hoa"

    # Chỉ người đã nhận mới trả lại được.
    await client.delete(f"/api/v1/events/{event['id']}/claim", headers=family.child)
    assert (await client.get(f"/api/v1/events/{event['id']}", headers=hoa)).json()["claimed_by"] == "Hoa"
    released = await client.delete(f"/api/v1/events/{event['id']}/claim", headers=hoa)
    assert released.json()["claimed_by"] is None
    parent_try = await client.post(f"/api/v1/events/{event['id']}/claim", headers=family.parent)
    assert parent_try.status_code == 403


async def test_child_in_quiet_hours_is_skipped_and_a_child_without_a_phone_is_passed_at_once(client, family, container):
    hoa_id, _ = await setup(client, family)
    # Tài đang trong giờ yên tĩnh cả ngày: báo Hoa trước.
    quiet = {"quiet_start": "00:00", "quiet_end": "23:59"}
    await client.patch("/api/v1/members/me/settings", json=quiet, headers=family.child)
    event = await ask(client, family, UNSURE)
    await container.dispatcher.run_once()
    assert [d.member_id for d in await alerts(container, event["id"])] == [hoa_id]


async def test_no_phone_hands_off_without_waiting(client, family, container):
    hoa_id, _ = await setup(client, family)
    async with container.sessionmaker() as session:
        from src.db.models import Device

        await session.execute(update(Device).where(Device.member_id == family.child_member_id).values(push_token=None))
        await session.commit()
    event = await ask(client, family, UNSURE)
    await container.dispatcher.run_once()
    await container.dispatcher.run_once()
    assert [d.member_id for d in await alerts(container, event["id"])] == [family.child_member_id, hoa_id]


def test_weekly_rotation_moves_the_first_child():
    from datetime import datetime

    from src.core.clock import VIETNAM

    a, b, c = (
        Member(id=x, role="child", display_name=x, created_at=datetime(2026, 1, 1, tzinfo=VIETNAM)) for x in "abc"
    )
    settings = FamilySettings(duty_enabled=True, duty_order=["a", "b", "c"], duty_rotate_weekly=True)
    monday = datetime(2026, 12, 7, 9, tzinfo=VIETNAM)
    this_week = [m.id for m in duty.ordered_children(settings, [a, b, c], monday)]
    next_week = [m.id for m in duty.ordered_children(settings, [a, b, c], monday + timedelta(days=7))]
    assert next_week == this_week[1:] + this_week[:1]
    sunday = monday + timedelta(days=6, hours=14)
    assert [m.id for m in duty.ordered_children(settings, [a, b, c], sunday)] == this_week
    fixed = settings.model_copy(update={"duty_rotate_weekly": False})
    assert [m.id for m in duty.ordered_children(fixed, [c, a, b], monday)] == ["a", "b", "c"]

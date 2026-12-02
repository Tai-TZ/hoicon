"""Hỏi lại thông tin cũ: quá 6 tháng chưa sửa hay xem lại thì nhắc người con; "Vẫn đúng" hoặc sửa là hết nhắc."""

from datetime import timedelta

from sqlalchemy import select, update

from src.core.clock import utcnow
from src.db.models import AlertDelivery, FamilyContact, FamilyNote, Member, Prescription
from src.services.care import CareWorker, at_vietnam, vietnam_day
from tests.conftest import setup_family

OLD = timedelta(days=200)


async def add_everything(client, family) -> dict[str, str]:
    """Một lời dặn, một người trong danh bạ, hồ sơ của mẹ và một đơn thuốc; trả id theo loại."""
    child = family.child
    note = await client.post(
        "/api/v1/notes", json={"question": "Wifi nhà mình", "answer": "Tên mạng NhaTai"}, headers=child
    )
    contact = await client.post(
        "/api/v1/contacts", json={"name": "Bác sĩ Hùng", "relation": "bác sĩ", "phone": "0912345678"}, headers=child
    )
    profile = await client.put(
        f"/api/v1/members/{family.parent_member_id}/profile", json={"allergies": "Penicillin"}, headers=child
    )
    body = {"title": "Đơn huyết áp", "items": [{"drug": "Amlodipin 5mg", "dose": "1 viên", "times": ["07:00"]}]}
    prescription = await client.post("/api/v1/prescriptions", json=body, headers=child)
    assert {note.status_code, contact.status_code, profile.status_code, prescription.status_code} <= {200, 201}
    return {
        "note": note.json()["id"],
        "contact": contact.json()["id"],
        "profile": family.parent_member_id,
        "prescription": prescription.json()["id"],
    }


async def age_everything(container, by: timedelta = OLD) -> None:
    then = utcnow() - by
    async with container.sessionmaker() as session:
        await session.execute(update(FamilyNote).values(updated_at=then))
        await session.execute(update(FamilyContact).values(updated_at=then - timedelta(days=1)))
        await session.execute(update(Member).values(profile_updated_at=then))
        await session.execute(update(Prescription).values(confirmed_at=then))
        await session.commit()


async def stale(client, family) -> list[dict]:
    response = await client.get("/api/v1/info/stale", headers=family.child)
    assert response.status_code == 200, response.text
    return response.json()["items"]


async def test_fresh_information_is_not_stale(client, family):
    await add_everything(client, family)
    assert await stale(client, family) == []


async def test_old_information_is_listed_oldest_first_until_confirmed_or_edited(client, family, container):
    ids = await add_everything(client, family)
    await age_everything(container)
    items = await stale(client, family)
    assert items[0] == {**items[0], "kind": "contact", "title": "Bác sĩ Hùng (bác sĩ)"}  # cũ nhất
    assert {i["kind"]: i["id"] for i in items} == ids
    assert {i["title"] for i in items} >= {"Wifi nhà mình", "Đơn huyết áp"}

    still_right = {"kind": "profile", "id": ids["profile"]}
    assert (await client.post("/api/v1/info/reviews", json=still_right, headers=family.child)).status_code == 204
    edited = {"name": "Bác sĩ Hùng", "relation": "bác sĩ", "phone": "0987654321"}
    await client.put(f"/api/v1/contacts/{ids['contact']}", json=edited, headers=family.child)
    assert {i["kind"] for i in await stale(client, family)} == {"note", "prescription"}
    # Bấm "Vẫn đúng" không đổi giờ xác nhận đơn thuốc (giờ uống bỏ lỡ tính theo giờ đó).
    await client.post(
        "/api/v1/info/reviews", json={"kind": "prescription", "id": ids["prescription"]}, headers=family.child
    )
    async with container.sessionmaker() as session:
        confirmed = await session.scalar(select(Prescription.confirmed_at))
    assert utcnow() - confirmed > timedelta(days=199)


async def test_review_checks_the_item_belongs_to_the_family(client, family, container):
    ids = await add_everything(client, family)
    other = await setup_family(client, child_name="Lan")
    wrong_family = await client.post(
        "/api/v1/info/reviews", json={"kind": "note", "id": ids["note"]}, headers=other.child
    )
    assert wrong_family.status_code == 404
    wrong_kind = await client.post(
        "/api/v1/info/reviews", json={"kind": "contact", "id": ids["note"]}, headers=family.child
    )
    assert wrong_kind.status_code == 404
    by_parent = await client.post(
        "/api/v1/info/reviews", json={"kind": "note", "id": ids["note"]}, headers=family.parent
    )
    assert by_parent.status_code == 403
    assert (await client.get("/api/v1/info/stale", headers=family.parent)).status_code == 403


async def test_children_are_reminded_at_most_once_a_month(client, family, container):
    await add_everything(client, family)
    await age_everything(container)
    worker = CareWorker(container.sessionmaker)
    today = vietnam_day(utcnow())
    await worker.run_once(now=at_vietnam(today, "09:00"))  # chưa tới giờ nhắc

    async def reminders():
        async with container.sessionmaker() as session:
            return list(await session.scalars(select(AlertDelivery).where(AlertDelivery.kind == "review")))

    assert await reminders() == []
    await worker.run_once(now=at_vietnam(today, "10:05"))
    await worker.run_once(now=at_vietnam(today, "10:06"))
    [sent] = await reminders()
    assert sent.member_id == family.child_member_id and sent.urgent is False
    assert sent.title == "Xem lại thông tin của mẹ"
    assert sent.body.startswith("4 thông tin đã hơn 6 tháng chưa xem lại, ví dụ “Bác sĩ Hùng (bác sĩ)”.")

    await worker.run_once(now=at_vietnam(today + timedelta(days=7), "10:05"))  # chưa đủ 30 ngày
    assert len(await reminders()) == 1
    await worker.run_once(now=at_vietnam(today + timedelta(days=31), "10:05"))
    assert len(await reminders()) == 2

"""Xác nhận uống thuốc: bố mẹ bấm "Đã uống"; quá giờ chưa bấm thì ghi bỏ lỡ; bỏ lỡ hai lần liền thì báo con một lần."""

import base64
from datetime import timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import select, update

from src.core.clock import utcnow
from src.db.models import AlertDelivery, DoseLog, Prescription
from src.services.analysis.result import Analysis, DrugItem
from src.services.care import CareWorker, at_vietnam, vietnam_day
from tests.api.test_ask import FakeLlm, ask
from tests.conftest import JPEG, bearer, pair, setup_family

TODAY = vietnam_day(utcnow())
YESTERDAY = TODAY - timedelta(days=1)


def at(day, clock: str):
    return at_vietnam(day, clock)


@pytest.fixture
def clock(monkeypatch):
    """Đặt giờ "bây giờ" cho các endpoint thuốc."""

    def set_now(when):
        monkeypatch.setattr("src.api.routes.prescriptions.utcnow", lambda: when)

    return set_now


async def add_medicine(client, family, container, times=("07:00", "19:00")) -> None:
    body = {"title": "Đơn huyết áp", "items": [{"drug": "Amlodipin 5mg", "dose": "1 viên", "times": list(times)}]}
    assert (await client.post("/api/v1/prescriptions", json=body, headers=family.child)).status_code == 201
    # Đơn đã xác nhận từ ba ngày trước, để các giờ uống hôm qua và hôm nay đều được tính.
    async with container.sessionmaker() as session:
        await session.execute(update(Prescription).values(confirmed_at=utcnow() - timedelta(days=3)))
        await session.commit()


async def take(client, family, time: str, day=None):
    body = {"time": time} | ({"day": day.isoformat()} if day else {})
    return await client.post("/api/v1/doses", json=body, headers=family.parent)


async def dose_alerts(container) -> list[AlertDelivery]:
    async with container.sessionmaker() as session:
        return list(await session.scalars(select(AlertDelivery).where(AlertDelivery.kind == "dose")))


async def logs(container) -> dict[tuple, str]:
    async with container.sessionmaker() as session:
        return {(log.day, log.time): log.status for log in await session.scalars(select(DoseLog))}


async def test_parent_marks_a_dose_taken_and_children_see_it(client, family, container, clock):
    await add_medicine(client, family, container)
    clock(at(TODAY, "07:20"))
    taken = await take(client, family, "07:00")
    assert taken.status_code == 200 and taken.json()["status"] == "taken"
    assert (await take(client, family, "07:00")).status_code == 200  # bấm lại không lỗi, không thêm dòng

    today = (await client.get("/api/v1/doses/today", headers=family.child)).json()
    assert today["day"] == TODAY.isoformat()
    assert [(s["time"], s["status"]) for s in today["slots"]] == [("07:00", "taken"), ("19:00", "upcoming")]
    assert today["slots"][0]["drugs"] == ["Amlodipin 5mg 1 viên"]
    history = (await client.get("/api/v1/doses", headers=family.child)).json()["doses"]
    assert [(d["time"], d["status"]) for d in history] == [("07:00", "taken")]


async def test_dose_input_is_checked(client, family, container, clock):
    await add_medicine(client, family, container)
    clock(at(TODAY, "07:20"))
    assert (await take(client, family, "08:00")).status_code == 404  # không có giờ này
    assert (await take(client, family, "19:00")).status_code == 422  # chưa tới giờ
    assert (await take(client, family, "07:00", TODAY - timedelta(days=2))).status_code == 422
    assert (await take(client, family, "7h")).status_code == 422
    by_child = await client.post("/api/v1/doses", json={"time": "07:00"}, headers=family.child)
    assert by_child.status_code == 403


async def test_two_missed_doses_in_a_row_tell_children_once(client, family, container, clock):
    await add_medicine(client, family, container)
    clock(at(YESTERDAY, "07:05"))
    await take(client, family, "07:00")  # lần đầu bấm: bắt đầu theo dõi

    worker = CareWorker(container.sessionmaker)
    await worker.run_once(now=at(YESTERDAY, "21:30"))  # 19:00 hôm qua quá 2 tiếng: bỏ lỡ lần 1
    assert await dose_alerts(container) == []

    await worker.run_once(now=at(TODAY, "09:30"))  # 07:00 hôm nay: bỏ lỡ lần 2 liền
    await worker.run_once(now=at(TODAY, "09:31"))  # chạy lại không báo trùng
    alerts = await dose_alerts(container)
    assert [(a.member_id, a.urgent) for a in alerts] == [(family.child_member_id, False)]
    assert alerts[0].title == "Mẹ chưa xác nhận uống thuốc"
    assert "(19:00 hôm qua và 07:00 hôm nay)" in alerts[0].body and "chưa bấm “Đã uống”" in alerts[0].body
    assert alerts[0].data == {"type": "dose", "day": TODAY.isoformat(), "time": "07:00"}

    await worker.run_once(now=at(TODAY, "21:30"))  # lần thứ 3 liền: đã báo rồi, không báo thêm
    assert len(await dose_alerts(container)) == 1

    # Bấm muộn cho giờ đã ghi bỏ lỡ: sửa thành đã uống.
    clock(at(TODAY, "22:00"))
    assert (await take(client, family, "19:00")).json()["status"] == "taken"
    assert (await logs(container))[(TODAY, "19:00")] == "taken"


async def test_a_taken_dose_breaks_the_streak(client, family, container, clock):
    await add_medicine(client, family, container)
    clock(at(YESTERDAY, "07:05"))
    await take(client, family, "07:00")
    worker = CareWorker(container.sessionmaker)
    await worker.run_once(now=at(YESTERDAY, "21:30"))  # bỏ lỡ 19:00 hôm qua
    clock(at(TODAY, "07:10"))
    await take(client, family, "07:00")
    await worker.run_once(now=at(TODAY, "21:30"))  # bỏ lỡ 19:00 hôm nay, nhưng 07:00 đã uống
    assert await dose_alerts(container) == []
    assert await logs(container) == {
        (YESTERDAY, "07:00"): "taken",
        (YESTERDAY, "19:00"): "missed",
        (TODAY, "07:00"): "taken",
        (TODAY, "19:00"): "missed",
    }


async def test_nothing_is_tracked_until_the_parent_first_taps_taken(client, family, container):
    """Máy bố mẹ còn bản app cũ chưa có nút "Đã uống": không ghi bỏ lỡ, không báo con."""
    await add_medicine(client, family, container)
    await CareWorker(container.sessionmaker).run_once(now=at(TODAY, "23:59"))
    assert await logs(container) == {} and await dose_alerts(container) == []


async def test_dose_check_can_be_turned_off(client, family, container, clock):
    await add_medicine(client, family, container)
    clock(at(YESTERDAY, "07:05"))
    await take(client, family, "07:00")
    await client.patch("/api/v1/family/settings", json={"dose_check_enabled": False}, headers=family.child)
    await CareWorker(container.sessionmaker).run_once(now=at(TODAY, "23:59"))
    assert await logs(container) == {(YESTERDAY, "07:00"): "taken"}
    bad = await client.patch("/api/v1/family/settings", json={"dose_grace_minutes": 10}, headers=family.child)
    assert bad.status_code == 422


async def test_evening_digest_counts_doses(client, family, container, clock):
    await add_medicine(client, family, container)
    clock(at(TODAY, "07:05"))
    await take(client, family, "07:00")
    await CareWorker(container.sessionmaker).run_once(now=at(TODAY, "23:59"))
    digest = (await client.get("/api/v1/digest", headers=family.child)).json()
    assert digest["doses_taken"] == 1 and digest["doses_missed"] == 1
    assert "Thuốc: mẹ đã bấm “Đã uống” 1 lần, 1 lần chưa bấm." in digest["text"]


# ---------------------------------------------------------------- nhà có cả bố và mẹ


@pytest.fixture
async def dad(client, family) -> SimpleNamespace:
    body = {"role": "parent", "display_name": "Tâm", "title": "bố"}
    member = (await client.post("/api/v1/members", json=body, headers=family.child)).json()
    session = await pair(client, family.child, member["id"])
    return SimpleNamespace(id=member["id"], parent=bearer(session["token"]))


async def prescribe(client, family, member_id=None, times=("07:00", "19:00"), drug="Amlodipin", **extra):
    body = {"title": f"Đơn {drug}", "items": [{"drug": drug, "times": list(times)}], **extra}
    if member_id:
        body["member_id"] = member_id
    return await client.post("/api/v1/prescriptions", json=body, headers=family.child)


async def drugs_on(client, headers) -> list[str]:
    return [m["drug"] for m in (await client.get("/api/v1/medications", headers=headers)).json()["items"]]


async def backdate(container) -> None:
    async with container.sessionmaker() as session:
        await session.execute(update(Prescription).values(confirmed_at=utcnow() - timedelta(days=3)))
        await session.commit()


async def test_each_parent_only_gets_their_own_medicine(client, family, dad, clock):
    await prescribe(client, family, family.parent_member_id, drug="Amlodipin")
    await prescribe(client, family, dad.id, times=["08:00"], drug="Metformin")
    assert await drugs_on(client, family.parent) == ["Amlodipin"]
    assert await drugs_on(client, dad.parent) == ["Metformin"]
    assert sorted(await drugs_on(client, family.child)) == ["Amlodipin", "Metformin"]

    clock(at(TODAY, "08:10"))
    # Bố không ghi được giờ uống của mẹ, và mẹ bấm thì chỉ tính cho mẹ.
    assert (await take(client, dad, "07:00")).status_code == 404
    assert (await take(client, family, "07:00")).status_code == 200
    seen = (await client.get("/api/v1/doses/today", headers=family.child)).json()["slots"]
    assert [(s["member_id"], s["time"], s["status"]) for s in seen] == [
        (family.parent_member_id, "07:00", "taken"),
        (family.parent_member_id, "19:00", "upcoming"),
        (dad.id, "08:00", "due"),
    ]
    his = (await client.get("/api/v1/doses/today", headers=dad.parent)).json()["slots"]
    assert [s["time"] for s in his] == ["08:00"]


async def test_same_hour_is_tracked_for_each_parent(client, family, dad, container, clock):
    for member_id in (family.parent_member_id, dad.id):
        await prescribe(client, family, member_id)
    await backdate(container)
    clock(at(YESTERDAY, "07:05"))
    assert (await take(client, family, "07:00")).status_code == 200
    assert (await take(client, dad, "07:00")).status_code == 200
    clock(at(YESTERDAY, "19:05"))
    await take(client, family, "19:00")
    clock(at(TODAY, "07:05"))
    await take(client, family, "07:00")
    # Mẹ uống đủ, bố quên hai lần liền: chỉ báo về bố.
    await CareWorker(container.sessionmaker).run_once(now=at(TODAY, "09:30"))
    alert = (await dose_alerts(container))[0]
    assert len(await dose_alerts(container)) == 1
    assert alert.title == "Bố chưa xác nhận uống thuốc" and "gọi hỏi thăm bố nhé" in alert.body
    digest = (await client.get("/api/v1/digest", headers=family.child)).json()
    assert "Thuốc: bố đã bấm “Đã uống” 0 lần, 1 lần chưa bấm." in digest["text"]
    assert "Thuốc: mẹ đã bấm “Đã uống” 1 lần." in digest["text"]
    assert (digest["doses_taken"], digest["doses_missed"]) == (1, 1)


async def test_a_parent_who_never_taps_is_not_reported(client, family, dad, container, clock):
    for member_id in (family.parent_member_id, dad.id):
        await prescribe(client, family, member_id)
    await backdate(container)
    clock(at(YESTERDAY, "07:05"))
    await take(client, family, "07:00")
    await CareWorker(container.sessionmaker).run_once(now=at(YESTERDAY, "23:00"))
    async with container.sessionmaker() as session:
        assert {log.member_id for log in await session.scalars(select(DoseLog))} == {family.parent_member_id}


async def test_owner_is_never_guessed(client, family, dad, container, clock):
    """App bản cũ không gửi của ai: cả hai máy vẫn hiện để không ai lỡ thuốc, nhưng không ghi ai bỏ lỡ."""
    created = (await prescribe(client, family)).json()
    assert created["member_id"] is None
    await backdate(container)
    assert await drugs_on(client, family.parent) == await drugs_on(client, dad.parent) == ["Amlodipin"]
    clock(at(YESTERDAY, "07:05"))
    await take(client, dad, "07:00")
    await CareWorker(container.sessionmaker).run_once(now=at(TODAY, "23:00"))
    assert await logs(container) == {(YESTERDAY, "07:00"): "taken"}

    url = f"/api/v1/prescriptions/{created['id']}"
    body = {"title": "Đơn", "items": [{"drug": "Amlodipin", "times": ["07:00"]}]}
    chosen = await client.put(url, json=body | {"member_id": dad.id}, headers=family.child)
    assert chosen.json()["member_id"] == dad.id
    assert await drugs_on(client, family.parent) == []
    # Sửa bằng app bản cũ (không gửi của ai) thì giữ nguyên người đã chọn.
    assert (await client.put(url, json=body, headers=family.child)).json()["member_id"] == dad.id


async def test_owner_must_be_a_parent_of_this_family(client, family, dad):
    other = await setup_family(client)
    for stranger in (family.child_member_id, other.parent_member_id, "khong-co"):
        assert (await prescribe(client, family, stranger)).status_code in (404, 422)


async def test_removing_a_parent_takes_their_medicine_away(client, family, dad):
    """Thuốc của mẹ không bao giờ được thành thuốc của người còn lại."""
    await prescribe(client, family, family.parent_member_id)
    await client.delete(f"/api/v1/members/{family.parent_member_id}", headers=family.child)
    assert await drugs_on(client, dad.parent) == []


async def test_two_grandmothers_are_told_apart(client, family, container, clock):
    await client.patch("/api/v1/family", json={"parent_title": "bà"}, headers=family.child)
    await client.post("/api/v1/members", json={"role": "parent", "display_name": "Tư"}, headers=family.child)
    await prescribe(client, family, family.parent_member_id)
    clock(at(TODAY, "07:05"))
    await take(client, family, "07:00")
    digest = (await client.get("/api/v1/digest", headers=family.child)).json()
    assert "Thuốc: bà Lan đã bấm “Đã uống” 1 lần." in digest["text"]


async def test_photo_belongs_to_whoever_took_it_until_corrected(client, family, dad, container):
    container.analysis.llm = FakeLlm(
        Analysis(
            kind="prescription",
            risk="yellow",
            confidence=0.7,
            title="Đơn thuốc",
            answer="Con đọc được một thuốc.",
            prescription_items=[DrugItem(drug="Metformin", dose="1 viên", times=["07:00"])],
        )
    )
    event = await ask(client, dad.parent, image_base64=base64.b64encode(JPEG).decode())
    assert event["prescription"]["member_id"] == dad.id
    # Bố chụp hộ đơn của mẹ: chọn lại lúc xác nhận thì máy mẹ nhắc, máy bố không.
    url = f"/api/v1/prescriptions/{event['prescription']['id']}/confirm"
    wrong = await client.post(url, json={"member_id": family.child_member_id}, headers=dad.parent)
    assert wrong.status_code == 404
    done = await client.post(url, json={"member_id": family.parent_member_id}, headers=dad.parent)
    assert done.json()["prescription"]["member_id"] == family.parent_member_id
    assert await drugs_on(client, family.parent) == ["Metformin"] and await drugs_on(client, dad.parent) == []

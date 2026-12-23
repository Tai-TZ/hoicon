"""Sổ huyết áp: xếp mức, mã hoá, báo con khi rất cao, và không lộ số ra ngoài gia đình hay trong thông báo."""

import uuid
from datetime import datetime, timedelta

import pytest
from sqlalchemy import select

from src.core.clock import utcnow
from src.db.models import AlertDelivery, BloodPressure
from src.services import care
from src.services.blood_pressure import Reading, level_of
from tests.conftest import setup_family

URL = "/api/v1/blood-pressure"


async def measure(client, headers, top: int, bottom: int, **extra) -> dict:
    body = {"reading": {"systolic": top, "diastolic": bottom}, "client_request_id": uuid.uuid4().hex, **extra}
    response = await client.post(URL, json=body, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def alerts(container) -> list[AlertDelivery]:
    async with container.sessionmaker() as session:
        query = select(AlertDelivery).where(AlertDelivery.kind == "blood_pressure").order_by(AlertDelivery.id)
        return list(await session.scalars(query))


@pytest.mark.parametrize(
    ("top", "bottom", "level"),
    [
        (120, 75, "normal"),
        (134, 84, "normal"),
        (135, 80, "high"),
        (125, 85, "high"),
        (180, 120, "high"),
        (181, 90, "very_high"),
        (150, 121, "very_high"),
        (90, 60, "normal"),
        (89, 65, "low"),
        (100, 59, "low"),
    ],
)
def test_levels_follow_the_published_thresholds(top, bottom, level):
    assert level_of(Reading(systolic=top, diastolic=bottom)) == level


async def test_parent_logs_and_children_see_it_encrypted_at_rest(client, family, container):
    entry = await measure(client, family.parent, 128, 78)
    assert entry["level"] == "normal" and entry["member_id"] == family.parent_member_id
    listed = (await client.get(URL, headers=family.child)).json()["entries"]
    assert [(e["reading"]["systolic"], e["reading"]["diastolic"]) for e in listed] == [(128, 78)]
    async with container.sessionmaker() as session:
        row = await session.scalar(select(BloodPressure))
        assert "128" not in row.reading_enc and "systolic" not in row.reading_enc
    assert await alerts(container) == []


async def test_impossible_numbers_are_refused(client, family):
    for reading in ({"systolic": 80, "diastolic": 120}, {"systolic": 900, "diastolic": 80}, {"systolic": 120}):
        body = {"reading": reading, "client_request_id": uuid.uuid4().hex}
        assert (await client.post(URL, json=body, headers=family.parent)).status_code == 422


async def test_very_high_alerts_then_confirms_then_stops(client, family, container):
    for _ in range(4):
        await measure(client, family.parent, 190, 110)
    sent = await alerts(container)
    assert [d.data["stage"] for d in sent] == ["first", "again"]
    assert all(d.urgent and d.member_id == family.child_member_id for d in sent)
    # Con số là dữ liệu sức khoẻ, không được nằm trong thông báo.
    assert not any("190" in d.title + d.body or "110" in d.title + d.body for d in sent)


async def test_retry_of_the_same_request_is_one_reading_and_one_alert(client, family, container):
    first = await measure(client, family.parent, 190, 110, client_request_id="same-request")
    again = await measure(client, family.parent, 190, 110, client_request_id="same-request")
    assert first["id"] == again["id"]
    assert len(await alerts(container)) == 1


async def test_symptoms_alert_once_and_only_from_the_parent(client, family, container):
    entry = await measure(client, family.parent, 190, 110)
    assert (await client.post(f"{URL}/{entry['id']}/symptoms", headers=family.child)).status_code == 403
    for _ in range(2):
        marked = await client.post(f"{URL}/{entry['id']}/symptoms", headers=family.parent)
        assert marked.status_code == 200 and marked.json()["reading"]["symptoms"] is True
    assert [d.data["stage"] for d in await alerts(container)] == ["first", "symptoms"]


async def test_symptoms_cannot_be_slipped_in_without_an_alert(client, family):
    body = {
        "reading": {"systolic": 120, "diastolic": 80, "symptoms": True},
        "client_request_id": uuid.uuid4().hex,
    }
    saved = (await client.post(URL, json=body, headers=family.parent)).json()
    assert saved["reading"]["symptoms"] is False


async def test_child_logs_for_a_parent_and_removes_a_mistake(client, family):
    missing = {"reading": {"systolic": 120, "diastolic": 80}, "client_request_id": uuid.uuid4().hex}
    assert (await client.post(URL, json=missing, headers=family.child)).status_code == 404
    entry = await measure(client, family.child, 120, 80, member_id=family.parent_member_id)
    assert (await client.delete(f"{URL}/{entry['id']}", headers=family.child)).status_code == 204
    assert (await client.get(URL, headers=family.parent)).json()["entries"] == []


async def test_other_families_cannot_read_or_change_it(client, family):
    entry = await measure(client, family.parent, 128, 78)
    other = await setup_family(client)
    assert (await client.get(URL, headers=other.child)).json()["entries"] == []
    assert (await client.delete(f"{URL}/{entry['id']}", headers=other.child)).status_code == 404
    assert (await client.post(f"{URL}/{entry['id']}/symptoms", headers=other.parent)).status_code == 404
    body = {
        "reading": {"systolic": 120, "diastolic": 80},
        "member_id": family.parent_member_id,
        "client_request_id": uuid.uuid4().hex,
    }
    assert (await client.post(URL, json=body, headers=other.child)).status_code == 404


async def test_digest_counts_readings_without_numbers(client, family):
    await measure(client, family.parent, 128, 78)
    digest = (await client.get("/api/v1/digest", headers=family.child)).json()
    assert digest["blood_pressures"] == 1
    assert "đo huyết áp 1 lần" in digest["text"] and "128" not in digest["text"]
    assert care.Digest(day=None).blood_pressures == 0


async def test_reading_sent_late_keeps_its_time_and_says_so(client, family, container):
    entry = await measure(client, family.parent, 190, 110, seconds_ago=2 * 24 * 3600)
    age = utcnow() - datetime.fromisoformat(entry["measured_at"])
    assert timedelta(days=2) <= age < timedelta(days=2, minutes=1)
    await client.post(f"{URL}/{entry['id']}/symptoms", headers=family.parent)
    first, symptoms = await alerts(container)
    assert "vừa đo" not in first.title
    assert all("tin tới muộn vì máy mất mạng" in d.body and " ngày " in d.body for d in (first, symptoms))


async def test_reading_sent_right_away_has_no_late_note(client, family, container):
    await measure(client, family.parent, 190, 110, seconds_ago=30)
    (sent,) = await alerts(container)
    assert "vừa đo" in sent.title and "muộn" not in sent.body


async def test_a_late_old_reading_does_not_count_as_the_same_episode(client, family, container):
    await measure(client, family.parent, 190, 110, seconds_ago=5 * 3600)
    await measure(client, family.parent, 190, 110)
    assert [d.data["stage"] for d in await alerts(container)] == ["first", "first"]


async def test_future_or_ancient_readings_are_refused(client, family):
    for seconds in (-60, 31 * 24 * 3600):
        body = {
            "reading": {"systolic": 120, "diastolic": 80},
            "client_request_id": uuid.uuid4().hex,
            "seconds_ago": seconds,
        }
        assert (await client.post(URL, json=body, headers=family.parent)).status_code == 422

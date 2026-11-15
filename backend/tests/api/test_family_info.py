"""Thông tin gia đình: hồ sơ của bố mẹ (mã hoá), danh bạ tin cậy, lịch hẹn, và câu trả lời ngay từ các thông tin đó."""

from datetime import datetime, timedelta

from sqlalchemy import select

from src.core.clock import VIETNAM
from src.db.models import Member
from src.services.analysis.result import Analysis
from tests.api.test_ask import FakeLlm
from tests.api.test_notes_and_settings import ask
from tests.conftest import setup_family

PROFILE = {
    "birth_year": 1956,
    "address": "Số 5 ngõ 12 Thái Hà, Đống Đa, Hà Nội",
    "health_conditions": "Huyết áp cao, tiểu đường type 2",
    "allergies": "Dị ứng penicillin",
    "blood_type": "O+",
    "hospital": "Bệnh viện Thanh Nhàn",
    "insurance": "BHYT đăng ký khám ở Bệnh viện Thanh Nhàn",
    "notes": "Đeo máy trợ thính tai trái",
}


async def add_contact(client, family, **body) -> dict:
    payload = {"name": "Hùng", "relation": "Bác sĩ", "phone": "0903 123 456", "emergency": True, **body}
    response = await client.post("/api/v1/contacts", json=payload, headers=family.child)
    assert response.status_code == 201, response.text
    return response.json()


async def add_appointment(client, family, starts_at: datetime, **body) -> dict:
    payload = {"title": "Khám tim", "place": "Bệnh viện Bạch Mai", "starts_at": starts_at.isoformat(), **body}
    response = await client.post("/api/v1/appointments", json=payload, headers=family.child)
    assert response.status_code == 201, response.text
    return response.json()


def vietnam_day(offset_days: int, hour: int, minute: int = 0) -> datetime:
    today = datetime.now(VIETNAM).date() + timedelta(days=offset_days)
    return datetime(today.year, today.month, today.day, hour, minute, tzinfo=VIETNAM)


# ---------------------------------------------------------------- hồ sơ


async def test_parent_profile_is_encrypted_and_readable_by_family(client, family, container):
    put = await client.put(f"/api/v1/members/{family.parent_member_id}/profile", json=PROFILE, headers=family.child)
    assert put.status_code == 200 and put.json()["allergies"] == "Dị ứng penicillin" and put.json()["updated_at"]

    async with container.sessionmaker() as session:
        stored = await session.scalar(select(Member.profile_enc).where(Member.id == family.parent_member_id))
    assert "penicillin" not in stored and "Thanh" not in stored

    own = (await client.get(f"/api/v1/members/{family.parent_member_id}/profile", headers=family.parent)).json()
    assert own["blood_type"] == "O+"
    empty = (await client.get(f"/api/v1/members/{family.child_member_id}/profile", headers=family.child)).json()
    assert empty["allergies"] == "" and empty["birth_year"] is None


async def test_profile_permissions(client, family):
    parent_edits_child = await client.put(
        f"/api/v1/members/{family.child_member_id}/profile", json={"notes": "x"}, headers=family.parent
    )
    assert parent_edits_child.status_code == 403
    parent_edits_self = await client.put(
        f"/api/v1/members/{family.parent_member_id}/profile",
        json={"notes": "Thích nghe cải lương"},
        headers=family.parent,
    )
    assert parent_edits_self.status_code == 200
    other = await setup_family(client, child_name="Nam")
    stranger = await client.get(f"/api/v1/members/{family.parent_member_id}/profile", headers=other.child)
    assert stranger.status_code == 404
    bad_year = await client.put(
        f"/api/v1/members/{family.parent_member_id}/profile", json={"birth_year": 1800}, headers=family.child
    )
    assert bad_year.status_code == 422


async def test_parent_questions_answered_from_profile(client, family):
    await client.put(f"/api/v1/members/{family.parent_member_id}/profile", json=PROFILE, headers=family.child)
    allergy = await ask(client, family, "Con ơi mẹ dị ứng thuốc gì nhỉ")
    assert allergy["analyzer"] == "family" and allergy["answer"] == "Theo hồ sơ con đã ghi: Dị ứng penicillin."
    assert allergy["risk"] == "green" and allergy["alert_status"] == "none"
    hospital = await ask(client, family, "Mẹ hay khám ở bệnh viện nào")
    assert "Bệnh viện Thanh Nhàn" in hospital["answer"]
    age = await ask(client, family, "Năm nay mẹ bao nhiêu tuổi rồi")
    years = datetime.now(VIETNAM).year - 1956
    assert age["answer"] == f"Theo hồ sơ con đã ghi, mẹ sinh năm 1956, năm nay {years} tuổi."


async def test_missing_profile_field_falls_through(client, family):
    event = await ask(client, family, "Mẹ dị ứng thuốc gì")
    assert event["analyzer"] != "family"


# ---------------------------------------------------------------- danh bạ


async def test_contacts_crud_and_validation(client, family):
    hung = await add_contact(client, family)
    assert hung["phone"] == "0903123456" and hung["position"] == 0
    lan = await add_contact(client, family, name="Cô Lan", relation="Hàng xóm", phone="0912000111", emergency=False)
    assert lan["position"] == 1

    moved = await client.put(
        f"/api/v1/contacts/{lan['id']}",
        json={
            "name": "Cô Lan",
            "relation": "Hàng xóm",
            "phone": "0912000111",
            "position": 0,
            "show_on_parent_home": True,
        },
        headers=family.child,
    )
    assert moved.json()["show_on_parent_home"] is True
    listed = (await client.get("/api/v1/contacts", headers=family.parent)).json()["contacts"]
    assert [c["name"] for c in listed] == ["Cô Lan", "Hùng"]

    bad_phone = await client.post("/api/v1/contacts", json={"name": "X", "phone": "123"}, headers=family.child)
    no_phone = await client.post("/api/v1/contacts", json={"name": "X"}, headers=family.child)
    by_parent = await client.post("/api/v1/contacts", json={"name": "X", "phone": "0912000222"}, headers=family.parent)
    assert [bad_phone.status_code, no_phone.status_code, by_parent.status_code] == [422, 422, 403]

    assert (await client.delete(f"/api/v1/contacts/{hung['id']}", headers=family.child)).status_code == 204
    other = await setup_family(client, child_name="Nam")
    assert (await client.delete(f"/api/v1/contacts/{lan['id']}", headers=other.child)).status_code == 404


async def test_asking_for_a_number_gives_a_call_button(client, family):
    await add_contact(client, family)
    event = await ask(client, family, "Số điện thoại bác sĩ Hùng là gì con")
    assert event["analyzer"] == "family" and event["call"] == {"name": "Hùng", "phone": "0903123456"}
    assert "0903 123 456" in event["answer"]
    by_role = await ask(client, family, "Mẹ muốn gọi bác sĩ")
    assert by_role["call"] == {"name": "Bác sĩ Hùng", "phone": "0903123456"}


async def test_children_are_in_the_phone_book_too(client, family):
    await client.post(
        "/api/v1/members", json={"role": "child", "display_name": "Hoa", "phone": "0988777666"}, headers=family.child
    )
    event = await ask(client, family, "Cho mẹ số của Hoa")
    assert event["call"] == {"name": "Hoa", "phone": "0988777666"}


async def test_two_matching_contacts_are_listed_without_a_single_call(client, family):
    await add_contact(client, family)
    await add_contact(client, family, name="Lan", phone="0912000111")
    event = await ask(client, family, "Gọi bác sĩ")
    assert event["call"] is None and "Hùng" in event["answer"] and "Lan" in event["answer"]


async def test_scam_mentioning_a_known_contact_is_not_confirmed(client, family):
    await add_contact(client, family)
    event = await ask(client, family, "Có người xưng bác sĩ Hùng gọi bảo mẹ chuyển tiền")
    assert event["analyzer"] != "family" and event["call"] is None and event["risk"] != "green"


# ---------------------------------------------------------------- lịch hẹn


async def test_appointments_answer_and_list(client, family):
    tomorrow = vietnam_day(1, 8, 30)
    created = await add_appointment(client, family, tomorrow, member_id=family.parent_member_id)
    assert created["reminders"] == [1440, 120] and created["created_by"] == "Tài"
    await add_appointment(client, family, vietnam_day(10, 9), title="Đám giỗ ông")

    event = await ask(client, family, "Mai mẹ có lịch khám không con")
    assert event["analyzer"] == "family"
    assert "lúc 08:30: Khám tim, ở Bệnh viện Bạch Mai" in event["answer"]
    today = await ask(client, family, "Hôm nay mẹ có lịch hẹn gì không")
    assert today["answer"] == "Trong lịch con đã ghi, mẹ không có hẹn nào hôm nay."

    listed = (await client.get("/api/v1/appointments", headers=family.parent)).json()["appointments"]
    assert [a["title"] for a in listed] == ["Khám tim", "Đám giỗ ông"]


async def test_appointment_validation(client, family):
    naive = await client.post(
        "/api/v1/appointments", json={"title": "Tái khám", "starts_at": "2030-01-02T08:00:00"}, headers=family.child
    )
    assert naive.json()["starts_at"].startswith("2030-01-02T01:00:00")  # 08:00 giờ Việt Nam
    too_many = {"title": "x", "starts_at": "2030-01-02T08:00:00+07:00", "reminders": [10, 20, 30, 40]}
    too_early = {"title": "x", "starts_at": "2030-01-02T08:00:00+07:00", "reminders": [20000]}
    other = await setup_family(client, child_name="Nam")
    foreign = {"title": "x", "starts_at": "2030-01-02T08:00:00+07:00", "member_id": other.parent_member_id}
    statuses = [
        (await client.post("/api/v1/appointments", json=body, headers=family.child)).status_code
        for body in (too_many, too_early)
    ] + [(await client.post("/api/v1/appointments", json=foreign, headers=family.child)).status_code]
    assert statuses == [422, 422, 404]


# ---------------------------------------------------------------- với LLM


async def test_llm_sees_family_info_and_may_repeat_contact_numbers(client, family, container):
    await add_contact(client, family)
    await client.put(f"/api/v1/members/{family.parent_member_id}/profile", json=PROFILE, headers=family.child)
    fake = FakeLlm(
        Analysis(
            kind="other", risk="green", confidence=0.8, title="Đi khám", answer="Mẹ gọi bác sĩ Hùng 0903123456 nhé."
        )
    )
    container.analysis.llm = fake
    event = await ask(client, family, "Mẹ thấy chóng mặt nhẹ, có nên đi khám không")
    assert "0903123456" in event["answer"]
    joined = "\n".join(fake.inp.family_lines)
    assert "Bác sĩ Hùng: 0903123456" in joined and "Dị ứng penicillin" in joined

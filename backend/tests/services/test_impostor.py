"""Số lạ xưng người quen: tin nhắc tên người trong danh bạ gia đình mà gửi từ số chưa lưu, hay báo vừa đổi số."""

import base64

from sqlalchemy import update

from src.db.models import Member
from src.services.analysis.impostor import name_key
from tests.conftest import JPEG

DOCTOR_PHONE = "0912345678"


async def ask(client, family, **body) -> dict:
    response = await client.post("/api/v1/ask", json=body, headers=family.parent)
    assert response.status_code == 200, response.text
    return response.json()


async def add_contact(client, family, name: str, phone: str, relation: str = "") -> None:
    body = {"name": name, "relation": relation, "phone": phone}
    assert (await client.post("/api/v1/contacts", json=body, headers=family.child)).status_code == 201


def test_name_key_drops_titles():
    assert name_key("Bác sĩ Hùng") == "Hùng"
    assert name_key("Cô Lan hàng xóm") == "Lan"
    assert name_key("Chú Ba") == "Chú Ba"  # toàn chức danh: tìm cả cụm


async def test_known_name_from_a_strange_number_points_to_the_saved_number(client, family):
    await add_contact(client, family, "Bác sĩ Hùng", DOCTOR_PHONE, "bác sĩ")
    event = await ask(client, family, text="Số 0389 777 888 nhắn: Bác sĩ Hùng đây, cô lưu số mới của tôi nhé")
    assert event["risk"] == "yellow" and event["needs_review"] is True
    assert "Xưng người quen, số lạ" in event["signals"]
    assert "xưng là Bác sĩ Hùng nhưng gửi từ số lạ" in event["answer"]
    assert event["call"] == {"name": "Bác sĩ Hùng", "phone": DOCTOR_PHONE}  # số đã lưu, không phải số trong tin
    assert "Gọi số cũ đã lưu để hỏi" in event["actions"]


async def test_child_name_with_a_new_number_and_money_is_red(client, family, container):
    async with container.sessionmaker() as session:
        await session.execute(update(Member).where(Member.id == family.child_member_id).values(phone="0901234567"))
        await session.commit()
    text = "Tài đây, con mất máy rồi, đang dùng số này 0389777888, mẹ chuyển giúp con 5 triệu nhé"
    event = await ask(client, family, text=text)
    assert event["kind"] == "scam" and event["risk"] == "red"
    assert event["answer"].startswith("Tin này xưng là Tài nhưng gửi từ số lạ")
    assert event["call"] == {"name": "Tài", "phone": "0901234567"}
    assert "Tin xưng là Tài." in event["alert_summary"]


async def test_known_name_alone_or_with_the_saved_number_is_fine(client, family):
    await add_contact(client, family, "Bác sĩ Hùng", DOCTOR_PHONE, "bác sĩ")
    for text in (
        "Bác sĩ Hùng dặn uống thuốc sau ăn",
        "Bác sĩ Hùng số 0912 345 678 hẹn mai khám lại",
    ):
        event = await ask(client, family, text=text)
        assert "Xưng người quen, số lạ" not in event["signals"], text


async def test_a_name_is_not_confused_with_a_common_word(client, family):
    await add_contact(client, family, "Cô Lan", "0911222333", "hàng xóm")
    event = await ask(client, family, text="Số 0389777888 gọi mấy lần rồi, mẹ có nên nghe không")
    assert "Xưng người quen, số lạ" not in event["signals"]


async def test_photo_text_without_diacritics_is_checked_too(client, family):
    await add_contact(client, family, "Bác sĩ Hùng", DOCTOR_PHONE, "bác sĩ")
    photo = base64.b64encode(JPEG).decode()
    event = await ask(client, family, image_base64=photo, image_text="0389777888\nBac si Hung day, co luu so moi nhe")
    assert "Xưng người quen, số lạ" in event["signals"]
    assert event["call"] == {"name": "Bác sĩ Hùng", "phone": DOCTOR_PHONE}


async def test_new_number_claim_without_a_number_names_who_it_claims_to_be(client, family):
    event = await ask(client, family, text="Có người nhắn: Tài đây, con đổi số rồi, mẹ lưu số này nhé")
    assert event["risk"] == "red"
    assert event["answer"].startswith("Tin này xưng là Tài và báo đổi số. Hỏi Con chưa có số mới đó.")

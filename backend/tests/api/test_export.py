"""Tải dữ liệu gia đình (C11): đủ mục, chỉ người con tải được, không lẫn dữ liệu nhà khác, không lộ khoá."""

import base64
import re
import uuid

from sqlalchemy import select

from src.db.models import Device
from tests.conftest import JPEG, register_push, setup_family

URL = "/api/v1/family/export"


async def ok(response):
    assert response.status_code < 300, response.text
    return response.json() if response.content else None


async def fill(client, family) -> None:
    """Mỗi mục một dòng, nhập qua API như app làm."""
    child, parent = family.child, family.parent
    event = await ok(await client.post("/api/v1/ask", json={"text": "Tivi không lên hình <b>"}, headers=parent))
    reply = {"event_id": event["id"], "text": "Mẹ bấm nút nguồn nhé"}
    await ok(await client.post("/api/v1/replies", json=reply, headers=child))
    await ok(
        await client.put(
            f"/api/v1/members/{family.parent_member_id}/profile",
            json={"birth_year": 1956, "allergies": "Penicillin", "health_conditions": "Tăng huyết áp"},
            headers=child,
        )
    )
    contact = {"name": "Bác sĩ Hoà", "phone": "0909 111 222", "relation": "Phòng khám"}
    await ok(await client.post("/api/v1/contacts", json=contact, headers=child))
    appointment = {
        "title": "Khám tim",
        "place": "Bệnh viện Quận 5",
        "starts_at": "2027-01-05T01:30:00Z",
        "member_id": family.parent_member_id,
        "reminders": [],
    }
    await ok(await client.post("/api/v1/appointments", json=appointment, headers=child))
    prescription = {
        "title": "Đơn tim mạch",
        "items": [{"drug": "Amlodipin 5mg", "dose": "1 viên", "times": ["07:00"], "note": "sau ăn"}],
    }
    await ok(await client.post("/api/v1/prescriptions", json=prescription, headers=child))
    note = {"question": "Mật khẩu wifi", "answer": "Ở dưới cục wifi"}
    await ok(await client.post("/api/v1/notes", json=note, headers=child))
    reading = {"reading": {"systolic": 128, "diastolic": 78, "pulse": 71}, "client_request_id": uuid.uuid4().hex}
    await ok(await client.post("/api/v1/blood-pressure", json=reading, headers=parent))
    await ok(await client.post("/api/v1/checkins", json={"status": "tired"}, headers=parent))


async def test_child_downloads_everything_the_family_entered(client, family):
    await fill(client, family)
    response = await client.get(URL, headers=family.child)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert response.headers["cache-control"] == "no-store"
    page = response.text
    for text in (
        "Tài",
        "Lan",
        "0912345678",
        "Penicillin",
        "Tăng huyết áp",
        "1956",
        "Bác sĩ Hoà",
        "0909111222",
        "Khám tim",
        "08:30 05/01/2027",  # giờ Việt Nam
        "Amlodipin 5mg",
        "sau ăn",
        "Mật khẩu wifi",
        "Ở dưới cục wifi",
        "128/78",
        "Hơi mệt",
        "Mẹ bấm nút nguồn nhé",
    ):
        assert text in page, text
    # Chữ người dùng gõ không thành thẻ HTML; trang không có script và không tải gì từ ngoài.
    assert "Tivi không lên hình &lt;b&gt;" in page
    assert "<script" not in page and "http" not in page and "src=" not in page


async def test_parent_and_strangers_cannot_download(client, family):
    assert (await client.get(URL, headers=family.parent)).status_code == 403
    assert (await client.get(URL)).status_code == 401


async def test_export_never_mixes_families(client, family):
    await fill(client, family)
    other = await setup_family(client, child_name="Hùng", parent_name="Mai", child_phone="0977 000 111")
    page = (await client.get(URL, headers=other.child)).text
    assert "Hùng" in page and "0977000111" in page
    for secret in ("Penicillin", "Bác sĩ Hoà", "Khám tim", "Amlodipin", "wifi", "128/78", "nút nguồn", "Lan"):
        assert secret not in page, secret


async def test_export_leaves_out_keys_and_says_what_is_missing(client, family, container):
    await register_push(client, family.parent)
    photo = {"image_base64": base64.b64encode(JPEG).decode()}
    await ok(await client.post("/api/v1/ask", json=photo, headers=family.parent))
    page = (await client.get(URL, headers=family.child)).text
    async with container.sessionmaker() as session:
        for device in await session.scalars(select(Device)):
            assert device.token_hash not in page
    assert "ExponentPushToken" not in page
    assert not re.search(r"\b[0-9a-f]{32}\b", page)  # không có mã nội bộ
    assert "không kèm ảnh" in page and "(gửi ảnh)" in page


async def test_empty_family_still_gets_a_readable_page(client, family):
    page = (await client.get(URL, headers=family.child)).text
    assert page.count("Chưa có gì.") >= 7


async def test_export_is_rate_limited(client, family):
    codes = [(await client.get(URL, headers=family.child)).status_code for _ in range(11)]
    assert codes[:10] == [200] * 10 and codes[10] == 429

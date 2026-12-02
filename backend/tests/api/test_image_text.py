"""Chữ máy bố mẹ tự đọc trong ảnh (OCR trên máy): bộ luật xét được ảnh tin nhắn mà không cần AI."""

import base64

from src.services.analysis.result import Analysis
from tests.api.test_ask import POLICE_SCAM, FakeLlm
from tests.conftest import JPEG, setup_family

PHOTO = base64.b64encode(JPEG).decode()


async def ask(client, headers, **body) -> dict:
    response = await client.post("/api/v1/ask", json=body, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_scam_text_read_from_a_photo_is_red_without_ai(client, family):
    event = await ask(client, family.parent, image_base64=PHOTO, image_text=POLICE_SCAM)
    assert event["analyzer"] == "rules" and event["kind"] == "scam" and event["risk"] == "red"
    assert event["signals"] and event["image_text"] == POLICE_SCAM
    assert event["image_url"]  # ảnh vẫn được lưu để người con xem


async def test_text_without_diacritics_is_still_read(client, family):
    # OCR hay làm mất dấu tiếng Việt: bộ luật so khớp cả chữ không dấu.
    no_marks = "Toi la can bo cong an, ba lien quan rua tien, chuyen tien vao tai khoan tam giu ngay hom nay"
    event = await ask(client, family.parent, image_base64=PHOTO, image_text=no_marks)
    assert event["risk"] == "red"


async def test_reported_number_in_a_photo_is_red(client, family):
    first = await ask(client, family.parent, text="Số 0389111222 gọi bảo chuyển tiền gấp vào tài khoản")
    await client.post(f"/api/v1/events/{first['id']}/report", json={}, headers=family.child)
    other = await setup_family(client, child_name="Nam")
    event = await ask(client, other.parent, image_base64=PHOTO, image_text="Lien he 0389 111 222 de nhan qua")
    assert event["risk"] == "red" and "1 gia đình" in event["answer"]


async def test_emergency_words_in_a_photo_do_not_tell_parents_to_call_115(client, family):
    paper = "BỆNH VIỆN BẠCH MAI - KHOA CẤP CỨU. Giấy hẹn tái khám ngày 12/12. Bệnh nhân khó thở nhẹ, đã ổn định."
    event = await ask(client, family.parent, image_base64=PHOTO, image_text=paper)
    assert event["kind"] != "emergency" and event["risk"] == "yellow" and event["needs_review"] is True
    assert "Chữ trong ảnh: “BỆNH VIỆN BẠCH MAI" in event["alert_summary"]
    # Lời của chính bố mẹ thì vẫn là cấp cứu.
    spoken = await ask(client, family.parent, image_base64=PHOTO, image_text=paper, text="Mẹ đau ngực, khó thở quá")
    assert spoken["kind"] == "emergency" and spoken["risk"] == "red"


async def test_image_text_without_a_photo_is_ignored(client, family):
    event = await ask(client, family.parent, text="Nấu canh chua thế nào", image_text=POLICE_SCAM)
    assert event["image_text"] is None and event["risk"] != "red"
    too_long = await client.post(
        "/api/v1/ask", json={"image_base64": PHOTO, "image_text": "a" * 4001}, headers=family.parent
    )
    assert too_long.status_code == 422


async def test_child_can_report_a_photo_using_the_text_read_on_the_phone(client, family):
    text = "Bấm link vneid-capnhat.com để cập nhật định danh"
    event = await ask(client, family.parent, image_base64=PHOTO, image_text=text)
    reported = await client.post(f"/api/v1/events/{event['id']}/report", json={}, headers=family.child)
    assert reported.json()["indicators"] == [{"kind": "url", "value": "vneid-capnhat.com", "reports": 1}]


async def test_llm_gets_the_text_read_from_the_photo(client, family, container):
    fake = FakeLlm(Analysis(kind="document", risk="green", confidence=0.9, title="Giấy hẹn", answer="Giấy hẹn khám."))
    container.analysis.llm = fake
    await ask(client, family.parent, image_base64=PHOTO, image_text="Giấy hẹn tái khám")
    assert fake.inp.image is not None and fake.inp.image_text == "Giấy hẹn tái khám"


def test_llm_prompt_marks_the_photo_text_as_possibly_wrong():
    from src.services.analysis.llm_analyzer import build_messages
    from src.services.analysis.rules import AnalysisInput

    human = build_messages(AnalysisInput(text=None, image=JPEG, image_text="Giay hen tai kham"), [], None)[1]
    texts = [part["text"] for part in human.content if part.get("type") == "text"]
    assert any("có thể sai chữ" in t and "Giay hen tai kham" in t for t in texts)

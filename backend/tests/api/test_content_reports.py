"""Báo câu trả lời sai hoặc không phù hợp (B11): điều kiện của Google Play cho nội dung do AI tạo."""

from sqlalchemy import select

from src import reports
from src.db.models import AlertDelivery, ContentReport
from tests.api.test_ask import ask
from tests.conftest import setup_family


async def report(client, headers, event_id: str, **body):
    return await client.post(f"/api/v1/events/{event_id}/content-report", json=body, headers=headers)


async def content_pushes(container) -> list[AlertDelivery]:
    async with container.sessionmaker() as session:
        return list(await session.scalars(select(AlertDelivery).where(AlertDelivery.kind == "content_report")))


async def test_parent_report_is_saved_and_tells_the_child_once(client, family, container):
    event = await ask(client, family.parent, text="Nấu canh chua thế nào")
    assert event["content_reported"] is False
    response = await report(client, family.parent, event["id"], reason="wrong", note="Thiếu me")
    assert response.status_code == 200, response.text
    assert response.json()["content_reported"] is True

    pushes = await content_pushes(container)
    assert len(pushes) == 1 and pushes[0].member_id == family.child_member_id
    assert pushes[0].title == "Mẹ báo một câu trả lời sai" and pushes[0].urgent is False
    assert pushes[0].data == {"type": "content_report", "event_id": event["id"]}

    # Báo lại thì sửa lý do, không báo người con thêm lần nữa.
    again = await report(client, family.parent, event["id"], reason="offensive")
    assert again.status_code == 200
    assert len(await content_pushes(container)) == 1
    async with container.sessionmaker() as session:
        saved = (await session.scalars(select(ContentReport))).one()
    assert saved.reason == "offensive" and saved.note == "" and saved.analyzer == event["analyzer"]


async def test_child_report_sends_no_push(client, family, container):
    event = await ask(client, family.parent, text="Nấu canh chua thế nào")
    assert (await report(client, family.child, event["id"], reason="harmful")).status_code == 200
    assert await content_pushes(container) == []
    seen = (await client.get(f"/api/v1/events/{event['id']}", headers=family.child)).json()
    assert seen["content_reported"] is True


async def test_other_families_and_bad_reasons_are_refused(client, family):
    event = await ask(client, family.parent, text="Nấu canh chua thế nào")
    other = await setup_family(client, child_name="Nam")
    assert (await report(client, other.parent, event["id"], reason="wrong")).status_code == 404
    assert (await report(client, family.parent, event["id"], reason="boring")).status_code == 422
    assert (await report(client, family.parent, event["id"], reason="wrong", note="a" * 301)).status_code == 422


async def test_operator_listing_hides_phone_numbers(client, family, container):
    event = await ask(client, family.parent, text="Số 0389777888 gọi bảo chuyển tiền gấp vào tài khoản")
    await report(client, family.parent, event["id"], reason="harmful", note="Nói chưa rõ")
    async with container.sessionmaker() as session:
        rows = await reports.collect(session, days=30)
    text = reports.render(rows, 30)
    assert "1 câu trả lời bị báo" in text and "có thể gây hại" in text and "bố mẹ báo" in text
    assert "Nói chưa rõ" in text and "0389777888" not in text and "số lạ" in text
    async with container.sessionmaker() as session:
        assert reports.render(await reports.collect(session, days=0), 0).startswith("Không có")

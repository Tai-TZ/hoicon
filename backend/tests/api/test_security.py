"""Xác thực, cách ly dữ liệu giữa các gia đình, header bảo mật và các giới hạn."""

import base64

from tests.api.test_ask import POLICE_SCAM
from tests.conftest import JPEG, bearer, setup_family

PROTECTED = [
    ("get", "/api/v1/me"),
    ("get", "/api/v1/events"),
    ("post", "/api/v1/ask"),
    ("get", "/api/v1/replies"),
    ("post", "/api/v1/replies"),
    ("get", "/api/v1/prescriptions"),
    ("get", "/api/v1/medications"),
    ("get", "/api/v1/scams/patterns"),
    ("get", "/api/v1/scams/lesson"),
    ("get", "/api/v1/blood-pressure"),
    ("post", "/api/v1/blood-pressure"),
    ("post", "/api/v1/blood-pressure/x/symptoms"),
    ("delete", "/api/v1/blood-pressure/x"),
    ("post", "/api/v1/tts"),
]


async def test_endpoints_require_a_token(client):
    for method, path in PROTECTED:
        response = await client.request(method, path, json={})
        assert response.status_code == 401, (method, path)
        assert response.headers["www-authenticate"] == "Bearer"


async def test_wrong_token_is_rejected(client):
    assert (await client.get("/api/v1/me", headers=bearer("khong-dung"))).status_code == 401


async def test_other_family_cannot_read_or_answer_our_events(client, family):
    event = (
        await client.post(
            "/api/v1/ask",
            json={"text": POLICE_SCAM, "image_base64": base64.b64encode(JPEG).decode()},
            headers=family.parent,
        )
    ).json()
    other = await setup_family(client, child_name="Nam")

    assert (await client.get("/api/v1/events", headers=other.child)).json()["events"] == []
    for path in (f"/api/v1/events/{event['id']}", f"/api/v1/events/{event['id']}/image"):
        assert (await client.get(path, headers=other.child)).status_code == 404
    assert (await client.post(f"/api/v1/events/{event['id']}/seen", headers=other.child)).status_code == 404
    fake_reply = await client.post(
        "/api/v1/replies", json={"event_id": event["id"], "text": "Chuyển đi"}, headers=other.child
    )
    assert fake_reply.status_code == 404
    assert (await client.get("/api/v1/replies", headers=family.parent)).json()["replies"] == []


async def test_parent_cannot_post_replies_as_child(client, family):
    response = await client.post("/api/v1/replies", json={"text": "Mẹ cứ chuyển tiền đi"}, headers=family.parent)
    assert response.status_code == 403


async def test_health_does_not_leak_configuration(client):
    body = (await client.get("/health")).json()
    assert set(body) == {"status", "version"}
    assert (await client.get("/health/ready")).json()["status"] == "ok"


async def test_responses_carry_request_id_and_security_headers(client):
    response = await client.get("/health", headers={"X-Request-ID": "abc12345-req"})
    assert response.headers["x-request-id"] == "abc12345-req"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "no-store"
    generated = await client.get("/health", headers={"X-Request-ID": "bad id with spaces"})
    assert generated.headers["x-request-id"] != "bad id with spaces"


async def test_oversized_body_is_rejected_before_parsing(client, family, container):
    huge = "a" * (container.settings.max_image_bytes * 2)
    response = await client.post("/api/v1/ask", content=f'{{"text": "{huge}"}}', headers=family.parent)
    assert response.status_code == 413


async def test_ask_is_rate_limited_per_device(client, family):
    statuses = [
        (await client.post("/api/v1/ask", json={"text": "Hôm nay thứ mấy"}, headers=family.parent)).status_code
        for _ in range(16)
    ]
    assert statuses[:15] == [200] * 15 and statuses[15] == 429


async def test_unexpected_errors_hide_details_outside_development(client, container, family, caplog):
    async def boom(*_args, **_kwargs):
        raise RuntimeError("bí mật nội bộ")

    container.analysis.analyze = boom
    response = await client.post("/api/v1/ask", json={"text": "x"}, headers=family.parent)
    assert response.status_code == 500 and "bí mật" not in response.text
    assert response.headers["x-request-id"] and response.headers["x-content-type-options"] == "nosniff"
    assert "bí mật nội bộ" in caplog.text

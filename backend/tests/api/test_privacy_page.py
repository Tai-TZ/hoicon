"""Trang chính sách bảo mật công khai /privacy: Google Play cần một đường link, nội dung phải giống trong app."""

from pathlib import Path

import pytest

from src.legal.privacy import POLICY_FILE, render_page

APP_POLICY = Path(__file__).resolve().parents[3] / "app" / "src" / "constants" / "privacy-policy.json"


async def test_privacy_page_is_public_static_html(client):
    response = await client.get("/privacy")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "default-src 'none'" in response.headers["content-security-policy"]
    assert response.headers["cache-control"] == "public, max-age=3600"
    page = response.text
    assert "<script" not in page and "Chính sách bảo mật của Hỏi Con" in page
    assert 'id="xoa-du-lieu"' in page and 'id="tra-loi-ai"' in page  # đường link xoá dữ liệu cho Google Play
    assert "người vận hành Hỏi Con đọc" in page
    assert 'id="lien-he"' not in page  # chưa cấu hình email thì không có mục liên hệ


def test_contact_email_is_shown_and_escaped():
    page = render_page("lien.he+<x>@example.com")
    assert 'id="lien-he"' in page and "lien.he+&lt;x&gt;@example.com" in page and "<x>" not in page


def test_policy_matches_the_app():
    if not APP_POLICY.exists():
        pytest.skip("Không có thư mục app (ví dụ trong image Docker).")
    assert POLICY_FILE.read_text(encoding="utf-8") == APP_POLICY.read_text(encoding="utf-8"), (
        "Chính sách trong app đã đổi: chạy `make policy` ở thư mục gốc."
    )

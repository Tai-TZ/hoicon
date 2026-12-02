from fastapi import APIRouter
from fastapi.responses import HTMLResponse

from src.api.deps import ContainerDep
from src.legal.privacy import render_page

router = APIRouter(tags=["pages"])

# Trang tĩnh: không script, không tải gì từ nơi khác; cho phép bộ nhớ đệm vì không có dữ liệu riêng của ai.
PAGE_HEADERS = {
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    "cache-control": "public, max-age=3600",
}


@router.get("/privacy", response_class=HTMLResponse, include_in_schema=False)
async def privacy(container: ContainerDep) -> HTMLResponse:
    """Chính sách bảo mật công khai, để điền vào Google Play và App Store."""
    return HTMLResponse(render_page(container.settings.privacy_contact_email), headers=PAGE_HEADERS)

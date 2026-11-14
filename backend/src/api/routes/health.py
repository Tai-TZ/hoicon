from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from src.api.deps import SessionDep
from src.core.version import VERSION
from src.schemas.misc import HealthOut

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthOut)
async def health() -> HealthOut:
    """Server còn sống. Không trả cấu hình (model, khoá…) ra ngoài."""
    return HealthOut(status="ok", version=VERSION)


@router.get("/health/ready", response_model=HealthOut)
async def ready(session: SessionDep) -> HealthOut | JSONResponse:
    """Server sẵn sàng nhận việc: cơ sở dữ liệu trả lời được."""
    try:
        await session.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse({"status": "database_unavailable", "version": VERSION}, status_code=503)
    return HealthOut(status="ok", version=VERSION)

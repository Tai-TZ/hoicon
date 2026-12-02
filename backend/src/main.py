import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api.router import api_router
from src.api.routes.health import router as health_router
from src.api.routes.pages import router as pages_router
from src.container import Container, build_container
from src.core.config import Settings, get_settings
from src.core.errors import install_error_handlers
from src.core.logging import setup_logging
from src.core.middleware import RequestContextMiddleware
from src.core.version import VERSION

logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None, container: Container | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        current: Container = app.state.container
        tasks: list[asyncio.Task] = []
        if settings.run_worker:
            tasks.append(asyncio.create_task(current.dispatcher.run_forever()))
            if current.telegram:
                tasks.append(asyncio.create_task(current.telegram.poll_forever()))
        logger.info(
            "Hỏi Con API %s chạy, môi trường %s, phân tích bằng %s", VERSION, settings.app_env, settings.analyzer
        )
        yield
        for task in tasks:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
        await current.close()

    is_prod = settings.app_env == "production"
    app = FastAPI(
        title=settings.app_name,
        version=VERSION,
        lifespan=lifespan,
        # Production không công khai tài liệu API.
        docs_url=None if is_prod else "/docs",
        redoc_url=None,
        openapi_url=None if is_prod else "/openapi.json",
    )
    app.state.container = container or build_container(settings)
    install_error_handlers(app, settings.is_dev)

    if settings.cors_origin_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origin_list,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        )
    # Thêm sau cùng nên chạy ngoài cùng: mọi phản hồi (kể cả lỗi CORS, 413) đều có mã request và header bảo mật.
    # Ảnh, bản thu giọng gửi dạng base64 dài hơn file gốc khoảng 4/3, cộng thêm phần JSON còn lại.
    app.add_middleware(
        RequestContextMiddleware,
        max_body_bytes=max(settings.max_image_bytes, settings.max_voice_sample_bytes) * 4 // 3 + 1_000_000,
        is_dev=settings.is_dev,
    )

    app.include_router(health_router)
    app.include_router(pages_router)
    app.include_router(api_router, prefix="/api/v1")
    return app


_settings = get_settings()
setup_logging(_settings.log_level, _settings.json_logs)
app = create_app(_settings)

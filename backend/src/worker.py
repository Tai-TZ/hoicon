"""Tiến trình nền riêng: gửi cảnh báo và nhận tin Telegram. Dùng khi chạy nhiều bản web (đặt RUN_WORKER=false ở web).

Chạy: python -m src.worker
"""

import asyncio
import logging

from src.container import build_container
from src.core.config import get_settings
from src.core.logging import setup_logging

logger = logging.getLogger(__name__)


async def main() -> None:
    settings = get_settings()
    setup_logging(settings.log_level, settings.json_logs)
    container = build_container(settings)
    jobs = [container.dispatcher.run_forever()]
    if container.telegram:
        jobs.append(container.telegram.poll_forever())
    try:
        await asyncio.gather(*jobs)
    finally:
        await container.close()


if __name__ == "__main__":
    asyncio.run(main())

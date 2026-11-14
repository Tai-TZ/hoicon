"""Tạo và giữ các dịch vụ dùng chung của một tiến trình. Test thay từng phần bằng bản giả qua tham số."""

from dataclasses import dataclass
from typing import Any

import httpx
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from src.core.config import Settings
from src.core.rate_limit import RateLimiter
from src.db.session import create_engine, create_sessionmaker
from src.services.alerts import AlertDispatcher
from src.services.analysis.llm_analyzer import build_llm_analyzer
from src.services.analysis.service import AnalysisService
from src.services.push import ExpoPushClient
from src.services.storage import FileStorage
from src.services.telegram import TelegramService
from src.services.telegram_bridge import DbTelegramBridge
from src.services.tts import TtsService


@dataclass
class Container:
    settings: Settings
    engine: AsyncEngine
    sessionmaker: async_sessionmaker[AsyncSession]
    storage: FileStorage
    analysis: AnalysisService
    dispatcher: AlertDispatcher
    telegram: TelegramService | None
    tts: TtsService
    rate_limiter: RateLimiter

    async def close(self) -> None:
        await self.engine.dispose()


def build_container(
    settings: Settings,
    *,
    analysis: AnalysisService | None = None,
    push: Any | None = None,
    telegram_client: httpx.AsyncClient | None = None,
    tts: TtsService | None = None,
) -> Container:
    engine = create_engine(settings.database_url_resolved)
    sessionmaker = create_sessionmaker(engine)
    storage = FileStorage(settings.storage_path, settings.secret_key)
    if analysis is None:
        analysis = AnalysisService(build_llm_analyzer(settings) if settings.analyzer == "llm" else None)
    if push is None and settings.push_enabled:
        push = ExpoPushClient(settings.expo_access_token)
    dispatcher = AlertDispatcher(sessionmaker, settings, storage, push, telegram=None)

    telegram = None
    if settings.telegram_bot_token and settings.telegram_bot_username:
        bridge = DbTelegramBridge(sessionmaker, settings.secret_key, dispatcher.wake)
        telegram = TelegramService(
            settings.telegram_bot_token, settings.telegram_bot_username, bridge, client=telegram_client
        )
        dispatcher.telegram = telegram

    if tts is None:
        tts = TtsService(settings.google_api_key, settings.tts_models, settings.tts_voice, settings.tts_timeout_seconds)
    return Container(settings, engine, sessionmaker, storage, analysis, dispatcher, telegram, tts, RateLimiter())

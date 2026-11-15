"""Tạo và giữ các dịch vụ dùng chung của một tiến trình. Test thay từng phần bằng bản giả qua tham số."""

from dataclasses import dataclass
from typing import Any

import httpx
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from src.core.config import Settings
from src.core.rate_limit import RateLimiter
from src.core.security import Cipher
from src.db.session import create_engine, create_sessionmaker
from src.services.alerts import AlertDispatcher
from src.services.analysis.llm_analyzer import build_llm_analyzer
from src.services.analysis.service import AnalysisService
from src.services.care import CareWorker
from src.services.push import ExpoPushClient
from src.services.storage import FileStorage
from src.services.telegram import TelegramService
from src.services.telegram_bridge import DbTelegramBridge
from src.services.voice.base import CloneProvider, SpeechProvider
from src.services.voice.elevenlabs import ElevenLabsVoice
from src.services.voice.gemini import GeminiVoice
from src.services.voice.profiles import VoiceCloneWorker
from src.services.voice.service import VoiceService
from src.services.voice.vieneu import VieNeuVoice


@dataclass
class Container:
    settings: Settings
    engine: AsyncEngine
    sessionmaker: async_sessionmaker[AsyncSession]
    storage: FileStorage
    analysis: AnalysisService
    dispatcher: AlertDispatcher
    telegram: TelegramService | None
    voice: VoiceService
    rate_limiter: RateLimiter
    cipher: Cipher

    async def close(self) -> None:
        await self.engine.dispose()


def _voice_provider(settings: Settings, name: str, client: httpx.AsyncClient) -> SpeechProvider | None:
    if name == "gemini":
        models = list(dict.fromkeys([settings.tts_model, *settings.tts_fallback_model_list]))
        return GeminiVoice(settings.google_api_key, models, settings.tts_voice, client)
    if name == "elevenlabs":
        return ElevenLabsVoice(
            settings.elevenlabs_api_key, settings.elevenlabs_model, settings.elevenlabs_default_voice_id, client
        )
    if name == "vieneu":
        return VieNeuVoice(settings.vieneu_url, settings.vieneu_api_key, client, settings.vieneu_default_voice)
    return None


def build_voice(settings: Settings) -> VoiceService:
    client = httpx.AsyncClient(timeout=settings.voice_timeout_seconds)
    natural = _voice_provider(settings, settings.voice_provider, client)
    # Cùng một nhà cung cấp cho cả hai việc thì dùng chung một đối tượng.
    same = settings.voice_clone_provider == settings.voice_provider
    clone = natural if same else _voice_provider(settings, settings.voice_clone_provider, client)
    return VoiceService(natural, clone)


def build_container(
    settings: Settings,
    *,
    analysis: AnalysisService | None = None,
    push: Any | None = None,
    telegram_client: httpx.AsyncClient | None = None,
    voice: VoiceService | None = None,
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

    dispatcher.extra_jobs.append(CareWorker(sessionmaker).run_once)
    voice = voice or build_voice(settings)
    if voice.clone is not None:
        clone: CloneProvider = voice.clone
        dispatcher.extra_jobs.append(VoiceCloneWorker(sessionmaker, storage, clone).run_once)
    return Container(
        settings,
        engine,
        sessionmaker,
        storage,
        analysis,
        dispatcher,
        telegram,
        voice,
        RateLimiter(),
        Cipher(settings.secret_key),
    )

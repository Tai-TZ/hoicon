"""Tạo giọng đọc và giữ trong bộ nhớ theo mã băm, để máy bố mẹ tải về phát và "Nghe lại" không phải tạo lại.

Hai nguồn giọng, đều tuỳ chọn và mặc định tắt:
- `natural`: giọng tự nhiên chung (Gemini, ElevenLabs hoặc máy chủ tự host).
- `clone`: giọng nhân bản của người con (ElevenLabs hoặc máy chủ tự host).
Tắt hết thì app đọc bằng giọng có sẵn của máy.
"""

import asyncio
import hashlib
import time
from collections import OrderedDict

from src.services.voice.base import CLONE_PREFIX, BuiltinVoice, CloneProvider, SpeechProvider, VoiceProviderError

MAX_CACHED = 128
CATALOG_SECONDS = 600


class VoiceUnavailableError(Exception):
    """Server chưa bật nguồn giọng phù hợp."""


class VoiceService:
    def __init__(self, natural: SpeechProvider | None = None, clone: CloneProvider | None = None) -> None:
        self.natural = natural
        self.clone = clone
        self._tasks: OrderedDict[str, asyncio.Task[tuple[bytes, str]]] = OrderedDict()
        self._catalog: tuple[float, list[BuiltinVoice]] | None = None

    @property
    def enabled(self) -> bool:
        return self.natural is not None or self.clone is not None

    def audio_id(self, provider: str, voice_id: str | None, cloned: bool, text: str) -> str:
        kind = "clone" if cloned else "natural"
        return hashlib.sha256(f"{provider}|{kind}|{voice_id or '-'}|{text}".encode()).hexdigest()[:32]

    async def speak(self, text: str, voice_id: str | None = None, *, cloned: bool = False) -> str:
        """Đọc `text`. `cloned`: `voice_id` là giọng nhân bản; không thì là giọng có sẵn (None: mặc định)."""
        provider: SpeechProvider | None = self.clone if cloned else self.natural
        if provider is None:
            raise VoiceUnavailableError()
        audio_id = self.audio_id(provider.name, voice_id, cloned, text)
        task = self._tasks.get(audio_id)
        if task is None or (task.done() and (task.cancelled() or task.exception())):
            # Hai lần hỏi cùng một câu chỉ gọi nhà cung cấp một lần.
            task = asyncio.create_task(provider.synthesize(text, voice_id))
            self._tasks[audio_id] = task
            while len(self._tasks) > MAX_CACHED:
                self._tasks.popitem(last=False)
        try:
            await asyncio.shield(task)
        except VoiceProviderError:
            raise
        except Exception as e:
            raise VoiceProviderError(str(e)) from e
        return audio_id

    async def natural_voices(self) -> list[BuiltinVoice]:
        """Giọng có sẵn để gia đình chọn, giữ trong bộ nhớ vài phút cho đỡ gọi máy chủ giọng."""
        if self.natural is None:
            return []
        now = time.monotonic()
        if self._catalog is None or now - self._catalog[0] > CATALOG_SECONDS:
            voices = [v for v in await self.natural.list_voices() if not v.id.startswith(CLONE_PREFIX)]
            self._catalog = (now, voices)
        return self._catalog[1]

    async def is_natural_voice(self, voice_id: str) -> bool:
        if voice_id.startswith(CLONE_PREFIX):
            return False
        try:
            return voice_id in {v.id for v in await self.natural_voices()}
        except VoiceProviderError:
            return False

    def get(self, audio_id: str) -> tuple[bytes, str] | None:
        task = self._tasks.get(audio_id)
        if task is None or not task.done() or task.cancelled() or task.exception():
            return None
        return task.result()

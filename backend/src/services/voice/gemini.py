"""Giọng tự nhiên bằng Gemini TTS (dùng GOOGLE_API_KEY). Chỉ chạy khi VOICE_PROVIDER=gemini."""

import base64
import io
import logging
import wave

import httpx

from src.services.voice.base import BuiltinVoice, VoiceProviderError

logger = logging.getLogger(__name__)

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
SAMPLE_RATE = 24000  # Gemini TTS trả PCM 16 bit, một kênh, 24 kHz.


def pcm_to_wav(pcm: bytes) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(pcm)
    return buffer.getvalue()


class GeminiVoice:
    name = "gemini"

    def __init__(self, api_key: str, models: list[str], voice: str, client: httpx.AsyncClient) -> None:
        self._api_key = api_key
        self.models = models
        self.voice = voice
        self._client = client

    async def synthesize(self, text: str, voice_id: str | None = None) -> tuple[bytes, str]:
        """Thử lần lượt các model: model hết hạn mức (429) hay quá tải thì dùng model kế tiếp."""
        last_error: Exception | None = None
        for model in self.models:
            try:
                return await self._call(model, text), "audio/wav"
            except Exception as e:
                last_error = e
                logger.warning("TTS %s lỗi (%s), thử model kế tiếp", model, e)
        raise VoiceProviderError(f"Gemini TTS lỗi: {last_error}")

    async def _call(self, model: str, text: str) -> bytes:
        response = await self._client.post(
            API_URL.format(model=model),
            headers={"x-goog-api-key": self._api_key},
            json={
                "contents": [{"parts": [{"text": text}]}],
                "generationConfig": {
                    "responseModalities": ["AUDIO"],
                    "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": self.voice}}},
                },
            },
        )
        response.raise_for_status()
        part = response.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
        return pcm_to_wav(base64.b64decode(part["data"]))

    async def list_voices(self) -> list[BuiltinVoice]:
        return []

"""ElevenLabs (trả phí): giọng tự nhiên và nhân bản giọng nhanh (Instant Voice Cloning).

Bản thu giọng được gửi ra nước ngoài (Mỹ): app phải nói rõ điều này khi xin đồng ý của người con.
"""

import httpx

from src.services.voice.base import BuiltinVoice, VoiceProviderError


class ElevenLabsVoice:
    name = "elevenlabs"
    keeps_voices = True

    def __init__(
        self,
        api_key: str,
        model: str,
        default_voice_id: str,
        client: httpx.AsyncClient,
        base_url: str = "https://api.elevenlabs.io",
        language_code: str = "vi",
    ) -> None:
        self._headers = {"xi-api-key": api_key}
        self.model = model
        self.default_voice_id = default_voice_id
        self.language_code = language_code
        self._base = base_url.rstrip("/")
        self._client = client

    async def _send(self, method: str, path: str, **kwargs) -> httpx.Response:
        try:
            response = await self._client.request(method, f"{self._base}{path}", headers=self._headers, **kwargs)
        except httpx.HTTPError as e:
            raise VoiceProviderError(f"ElevenLabs không trả lời: {type(e).__name__}") from None
        if response.status_code >= 400:
            raise VoiceProviderError(f"ElevenLabs trả HTTP {response.status_code}: {response.text[:200]}")
        return response

    async def synthesize(self, text: str, voice_id: str | None = None) -> tuple[bytes, str]:
        voice = voice_id or self.default_voice_id
        if not voice:
            raise VoiceProviderError("Chưa đặt ELEVENLABS_DEFAULT_VOICE_ID cho giọng tự nhiên")
        # Luôn gửi model_id: bỏ trống thì ElevenLabs dùng eleven_multilingual_v2, model không có tiếng Việt.
        # Chuẩn hoá chữ để đọc đúng số, ngày, liều thuốc.
        body: dict[str, str] = {"text": text, "model_id": self.model, "apply_text_normalization": "on"}
        if self.language_code:
            body["language_code"] = self.language_code
        response = await self._send(
            "POST", f"/v1/text-to-speech/{voice}", params={"output_format": "mp3_44100_128"}, json=body
        )
        return response.content, "audio/mpeg"

    async def create_voice(self, name: str, sample: bytes, media_type: str) -> str:
        # Không bật lọc nhiễu: với bản thu sạch nó làm giọng nhân bản kém giống hơn.
        response = await self._send(
            "POST",
            "/v1/voices/add",
            data={"name": name, "remove_background_noise": "false"},
            files={"files": ("mau", sample, media_type)},
        )
        body = response.json()
        voice_id = body.get("voice_id")
        if not voice_id:
            raise VoiceProviderError("ElevenLabs không trả voice_id")
        if body.get("requires_verification") or body.get("library_voice_match"):
            # ElevenLabs nghi giọng này cần xác minh hoặc trùng giọng có sẵn: không dùng.
            await self.delete_voice(str(voice_id))
            raise VoiceProviderError("ElevenLabs gắn cờ giọng này, không dùng")
        return str(voice_id)

    async def delete_voice(self, voice_id: str) -> None:
        await self._send("DELETE", f"/v1/voices/{voice_id}")

    async def list_voices(self) -> list[BuiltinVoice]:
        # Danh sách giọng của tài khoản có cả giọng nhân bản của mọi gia đình: không đưa ra cho người dùng chọn.
        return []

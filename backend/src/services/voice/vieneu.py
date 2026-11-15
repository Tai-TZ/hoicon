"""VieNeu-TTS tự host (https://github.com/pnnbao97/VieNeu-TTS, Apache-2.0): giọng tiếng Việt và nhân bản giọng
từ 3–8 giây mẫu, chạy được trên CPU. Dữ liệu không ra khỏi máy chủ của mình.

Nói chuyện với máy chủ `apps/openai_speech.py` của VieNeu:
    POST /v1/audio/speech  JSON {"model", "input", "voice", "response_format": "wav", "sample_rate"} -> audio/wav
    POST /v1/voices        multipart name, file, denoise, description -> {"id": name}
Header `Authorization: Bearer <VIENEU_API_KEY>`.

Giọng nhân bản chỉ nằm trong bộ nhớ của máy chủ VieNeu (khởi động lại là mất) và máy chủ không có API xoá giọng.
Vì vậy Hỏi Con giữ bản thu mẫu (đã mã hoá) để đăng ký lại khi máy chủ báo không còn giọng đó.
Giữ watermark của VieNeu (VIENEU_WATERMARK=1, mặc định): luật AI yêu cầu âm thanh giả giọng người thật có dấu máy đọc được.
"""

import httpx

from src.services.voice.base import CLONE_PREFIX, BuiltinVoice, VoiceMissingError, VoiceProviderError

MODEL = "vieneu-v3-turbo"
# VieNeu chọn bộ giải mã theo đuôi file.
_EXTENSIONS = {"audio/wav": "wav", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/flac": "flac"}


class VieNeuVoice:
    name = "vieneu"
    keeps_voices = False

    def __init__(self, base_url: str, api_key: str, client: httpx.AsyncClient, default_voice: str = "") -> None:
        self._base = base_url.rstrip("/")
        self._headers = {"authorization": f"Bearer {api_key}"} if api_key else {}
        self._client = client
        self.default_voice = default_voice

    async def _send(self, method: str, path: str, **kwargs) -> httpx.Response:
        try:
            return await self._client.request(method, f"{self._base}{path}", headers=self._headers, **kwargs)
        except httpx.HTTPError as e:
            raise VoiceProviderError(f"Máy chủ VieNeu không trả lời: {type(e).__name__}") from None

    async def synthesize(self, text: str, voice_id: str | None = None) -> tuple[bytes, str]:
        # 24 kHz thay vì 48 kHz mặc định: đủ cho giọng nói, file nhẹ bằng nửa khi tải về điện thoại.
        body: dict[str, str | int] = {"model": MODEL, "input": text, "response_format": "wav", "sample_rate": 24000}
        if voice_id or self.default_voice:
            body["voice"] = voice_id or self.default_voice
        response = await self._send("POST", "/v1/audio/speech", json=body)
        if response.status_code == 400 and voice_id:
            # Máy chủ khởi động lại thì mất giọng đã đăng ký; nơi gọi đăng ký lại rồi thử lần nữa.
            raise VoiceMissingError(response.text[:200])
        if response.status_code >= 400:
            raise VoiceProviderError(f"VieNeu trả HTTP {response.status_code}: {response.text[:200]}")
        return response.content, "audio/wav"

    async def create_voice(self, name: str, sample: bytes, media_type: str) -> str:
        filename = f"mau.{_EXTENSIONS.get(media_type, 'm4a')}"
        response = await self._send(
            "POST",
            "/v1/voices",
            data={"name": name, "denoise": "true", "description": "Hỏi Con"},
            files={"file": (filename, sample, media_type)},
        )
        if response.status_code >= 400:
            raise VoiceProviderError(f"VieNeu không nhận bản thu: HTTP {response.status_code} {response.text[:200]}")
        voice_id = response.json().get("id")
        if not voice_id:
            raise VoiceProviderError("VieNeu không trả id giọng")
        return str(voice_id)

    async def list_voices(self) -> list[BuiltinVoice]:
        response = await self._send("GET", "/v1/voices")
        if response.status_code >= 400:
            raise VoiceProviderError(f"VieNeu trả HTTP {response.status_code} khi lấy danh sách giọng")
        return [
            BuiltinVoice(str(v["id"]), str(v.get("name") or v["id"]), v.get("description") or "", v.get("gender") or "")
            for v in response.json().get("data", [])
            if v.get("id") and not str(v["id"]).startswith(CLONE_PREFIX)
        ]

    async def delete_voice(self, voice_id: str) -> None:
        # Máy chủ VieNeu không có API xoá: giọng chỉ còn trong bộ nhớ tới lần khởi động lại.
        # Phía Hỏi Con đã xoá bản thu mẫu nên không đăng ký lại được nữa.
        return None

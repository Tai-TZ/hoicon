"""Cấu hình đọc từ backend/.env hoặc biến môi trường. Nơi khác không đọc os.environ."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[2]
# Chỉ dùng khi dev. Production bắt buộc đặt SECRET_KEY riêng (server từ chối khởi động nếu thiếu).
DEV_SECRET_KEY = "dev-only-secret-key-change-me-in-production"

Provider = Literal["openai", "google", "anthropic"]


def provider_for(model: str) -> Provider:
    """Tên bắt đầu bằng "gemini" dùng Google, "claude" dùng Anthropic, còn lại dùng OpenAI (hoặc API tương thích)."""
    if model.startswith("gemini"):
        return "google"
    if model.startswith("claude"):
        return "anthropic"
    return "openai"


def _csv(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App
    app_name: str = "Hỏi Con API"
    app_env: Literal["development", "production", "test"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    # Log dạng JSON (một dòng một sự kiện) cho máy đọc. Bỏ trống: bật khi production.
    log_json: bool | None = None
    # App di động không cần CORS. Chỉ điền khi có trang web gọi API, nhiều địa chỉ cách nhau bằng dấu phẩy.
    cors_origins: str = ""
    # Khoá bí mật của server: băm mã ghép máy và mã hoá ảnh lưu trên đĩa. Đổi khoá thì ảnh cũ không đọc được nữa.
    secret_key: str = DEV_SECRET_KEY

    # Lưu trữ
    database_url: str = "sqlite+aiosqlite:///data/hoicon.sqlite3"
    storage_dir: str = "data/files"
    # Ảnh và lời nhắn thoại của câu trả lời được giữ bấy nhiêu ngày rồi tự xoá. Lời dặn giữ tới khi người con xoá.
    image_retention_days: int = 30
    max_image_bytes: int = 8 * 1024 * 1024
    max_audio_bytes: int = 3 * 1024 * 1024
    max_voice_sample_bytes: int = 10 * 1024 * 1024

    # Gửi cảnh báo: chạy vòng gửi trong cùng tiến trình web. Chạy nhiều bản web thì tắt và chạy `python -m src.worker`.
    run_worker: bool = True
    worker_interval_seconds: float = 2.0
    escalate_after_minutes: int = 10
    pairing_code_minutes: int = 15

    # Phân tích: "rules" chạy hoàn toàn trong server, không gọi dịch vụ AI nào. "llm" gọi model trong LLM_MODEL;
    # model lỗi thì tự quay về "rules".
    analyzer: Literal["rules", "llm"] = "rules"
    llm_model: str = ""
    # Các model dự phòng, cách nhau bằng dấu phẩy.
    llm_fallback_models: str = ""
    # API tương thích OpenAI (Ollama, LM Studio, vLLM…), ví dụ http://localhost:11434/v1
    llm_base_url: str = ""
    openai_api_key: str = ""
    google_api_key: str = ""
    anthropic_api_key: str = ""
    llm_timeout_seconds: float = 25.0
    llm_max_retries: int = 1
    # Sau từng này giây model chưa trả lời thì gọi thêm model kế tiếp, lấy câu trả lời đầu tiên.
    llm_stagger_seconds: float = 6.0
    # Model cho câu hỏi chữ ngắn. Câu có ảnh hoặc dài hơn LLM_HEAVY_TEXT_CHARS luôn dùng LLM_MODEL.
    llm_light_model: str = ""
    llm_heavy_text_chars: int = 300

    # Giọng đọc. Mặc định tắt cả hai: app đọc bằng giọng có sẵn của máy.
    # VOICE_PROVIDER: giọng tự nhiên chung. VOICE_CLONE_PROVIDER: nhân bản giọng người con (cần người con đồng ý).
    # Khuyên dùng "vieneu": VieNeu-TTS tự host, mã nguồn mở, miễn phí, dữ liệu không ra khỏi máy chủ của mình.
    voice_provider: Literal["", "vieneu", "elevenlabs", "gemini"] = ""
    voice_clone_provider: Literal["", "vieneu", "elevenlabs"] = ""
    voice_timeout_seconds: float = 30.0
    # Gemini TTS (dùng GOOGLE_API_KEY)
    tts_model: str = ""
    tts_voice: str = "Charon"
    tts_fallback_models: str = ""
    # ElevenLabs
    elevenlabs_api_key: str = ""
    elevenlabs_model: str = "eleven_flash_v2_5"
    elevenlabs_default_voice_id: str = ""
    # VieNeu-TTS tự host (máy chủ apps/openai_speech.py của VieNeu), ví dụ http://vieneu:8000
    vieneu_url: str = ""
    vieneu_api_key: str = ""
    # Tên một giọng có sẵn của VieNeu cho giọng tự nhiên chung; trống thì dùng giọng mặc định của máy chủ.
    vieneu_default_voice: str = ""

    # Thông báo đẩy qua Expo. EXPO_ACCESS_TOKEN chỉ cần khi bật "enhanced security" cho push trên Expo.
    push_enabled: bool = True
    expo_access_token: str = ""

    # Telegram (tuỳ chọn): mỗi người con tự nối tài khoản Telegram của mình trong app.
    telegram_bot_token: str = ""
    telegram_bot_username: str = ""

    # Email liên hệ ghi trên trang chính sách công khai /privacy (Google Play yêu cầu). Trống thì trang không có mục liên hệ.
    privacy_contact_email: str = ""

    @model_validator(mode="after")
    def _check(self) -> "Settings":
        if self.app_env == "production" and (self.secret_key == DEV_SECRET_KEY or len(self.secret_key) < 32):
            raise ValueError(
                "Production cần SECRET_KEY ngẫu nhiên, dài ít nhất 32 ký tự (ví dụ: openssl rand -hex 32)."
            )
        if self.analyzer == "llm" and not self.llm_model:
            raise ValueError("ANALYZER=llm cần điền LLM_MODEL.")
        providers = {self.voice_provider, self.voice_clone_provider} - {""}
        if "gemini" in providers and not (self.tts_model and self.google_api_key):
            raise ValueError("VOICE_PROVIDER=gemini cần TTS_MODEL và GOOGLE_API_KEY.")
        if "elevenlabs" in providers and not self.elevenlabs_api_key:
            raise ValueError("Dùng ElevenLabs cần ELEVENLABS_API_KEY.")
        if "vieneu" in providers and not self.vieneu_url:
            raise ValueError("Dùng VieNeu cần VIENEU_URL (địa chỉ máy chủ VieNeu tự host).")
        return self

    @property
    def is_dev(self) -> bool:
        return self.app_env == "development"

    @property
    def json_logs(self) -> bool:
        return self.app_env == "production" if self.log_json is None else self.log_json

    @property
    def cors_origin_list(self) -> list[str]:
        return _csv(self.cors_origins)

    @property
    def database_url_resolved(self) -> str:
        """Chuẩn hoá địa chỉ cơ sở dữ liệu.

        - Địa chỉ Postgres kiểu Render, Supabase, Heroku (postgres://, postgresql://, ?sslmode=) chuyển sang asyncpg.
        - Đường dẫn SQLite tương đối tính từ thư mục backend, để chạy lệnh ở đâu cũng ra cùng một file.
        """
        url = make_url(self.database_url)
        if url.drivername in ("postgres", "postgresql", "postgresql+psycopg2", "postgresql+psycopg"):
            url = url.set(drivername="postgresql+asyncpg")
        if url.drivername == "postgresql+asyncpg" and "sslmode" in url.query:
            ssl = url.query["sslmode"]
            url = url.difference_update_query(["sslmode"]).update_query_dict({"ssl": ssl})
        if url.get_backend_name() == "sqlite" and url.database and url.database != ":memory:":
            path = Path(url.database)
            if not path.is_absolute():
                path = BACKEND_DIR / path
                path.parent.mkdir(parents=True, exist_ok=True)
                url = url.set(database=str(path))
        return url.render_as_string(hide_password=False)

    @property
    def storage_path(self) -> Path:
        path = Path(self.storage_dir)
        return path if path.is_absolute() else BACKEND_DIR / path

    def api_key_for(self, model: str) -> str:
        provider = provider_for(model)
        if provider == "openai" and self.llm_base_url:
            # Model chạy local (Ollama…) không cần key thật nhưng thư viện bắt phải có.
            return self.openai_api_key or "not-needed"
        keys = {"google": self.google_api_key, "anthropic": self.anthropic_api_key, "openai": self.openai_api_key}
        return keys[provider]

    @property
    def light_model(self) -> str | None:
        """Model việc nhẹ, chỉ khi đã cấu hình và có API key."""
        name = self.llm_light_model.strip()
        return name if name and self.api_key_for(name) else None

    @property
    def fallback_models(self) -> list[str]:
        """Model dự phòng dùng được: khác model chính, không trùng nhau, và đã có API key."""
        models: list[str] = []
        for name in _csv(self.llm_fallback_models):
            if name != self.llm_model and name not in models and self.api_key_for(name):
                models.append(name)
        return models

    @property
    def tts_fallback_model_list(self) -> list[str]:
        return _csv(self.tts_fallback_models)


@lru_cache
def get_settings() -> Settings:
    return Settings()

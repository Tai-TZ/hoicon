import pytest
from pydantic import ValidationError

from src.core.config import DEV_SECRET_KEY, Settings, provider_for
from src.core.rate_limit import RateLimiter
from src.core.security import Cipher
from src.services.storage import FileStorage, detect_image_type


async def test_storage_round_trip_is_encrypted(tmp_path):
    storage = FileStorage(tmp_path, "secret-one")
    await storage.put("events/fam/abc", b"anh don thuoc")
    raw = (tmp_path / "events/fam/abc.bin").read_bytes()
    assert b"anh don thuoc" not in raw
    assert await storage.get("events/fam/abc") == b"anh don thuoc"
    await storage.delete("events/fam/abc")
    assert await storage.get("events/fam/abc") is None


async def test_storage_rejects_path_traversal(tmp_path):
    storage = FileStorage(tmp_path, "secret")
    for key in ("../etc/passwd", "/abs", "events/../../x", "A B"):
        with pytest.raises(ValueError):
            await storage.put(key, b"x")


def test_wrong_secret_cannot_decrypt():
    blob = Cipher("one").encrypt(b"data")
    with pytest.raises(Exception):
        Cipher("two").decrypt(blob)


def test_detect_image_type():
    assert detect_image_type(b"\xff\xd8\xff\xe0rest") == "image/jpeg"
    assert detect_image_type(b"\x89PNG\r\n\x1a\nrest") == "image/png"
    assert detect_image_type(b"RIFF\x00\x00\x00\x00WEBPVP8") == "image/webp"
    assert detect_image_type(b"MZ\x90\x00") is None


def test_rate_limiter_window():
    now = [0.0]
    limiter = RateLimiter(clock=lambda: now[0])
    assert [limiter.hit("k", 2, 60) for _ in range(2)] == [None, None]
    assert limiter.hit("k", 2, 60) == 60
    now[0] = 61
    assert limiter.hit("k", 2, 60) is None


def test_production_requires_real_secret():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app_env="production", secret_key=DEV_SECRET_KEY)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app_env="production", secret_key="short")
    assert Settings(_env_file=None, app_env="production", secret_key="x" * 40).json_logs is True


def test_llm_mode_needs_a_model():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, analyzer="llm", llm_model="")


def test_defaults_do_not_call_outside_services():
    settings = Settings(_env_file=None)
    assert settings.analyzer == "rules"
    assert settings.voice_provider == "" and settings.voice_clone_provider == ""
    assert settings.cors_origin_list == []


def test_provider_for_model_name():
    assert provider_for("gemini-3.1-flash-lite") == "google"
    assert provider_for("claude-haiku-5-5") == "anthropic"
    assert provider_for("qwen2.5vl:7b") == "openai"


def test_local_openai_compatible_model_needs_no_key():
    settings = Settings(_env_file=None, llm_base_url="http://localhost:11434/v1", llm_model="qwen2.5vl:7b")
    assert settings.api_key_for("qwen2.5vl:7b") == "not-needed"
    assert settings.api_key_for("claude-haiku-5-5") == ""


def test_fallback_models_skip_missing_keys_and_duplicates():
    settings = Settings(
        _env_file=None,
        llm_model="claude-sonnet-5-5",
        anthropic_api_key="a",
        llm_fallback_models="claude-sonnet-5-5, claude-haiku-5-5, gemini-3.1-flash-lite, claude-haiku-5-5",
    )
    assert settings.fallback_models == ["claude-haiku-5-5"]


def test_relative_sqlite_path_is_inside_backend(tmp_path):
    settings = Settings(_env_file=None, database_url="sqlite+aiosqlite:///data/x.sqlite3")
    assert settings.database_url_resolved.endswith("/backend/data/x.sqlite3")


def test_hosted_postgres_urls_use_asyncpg():
    render = Settings(_env_file=None, database_url="postgres://u:p@host:5432/db")
    assert render.database_url_resolved == "postgresql+asyncpg://u:p@host:5432/db"
    supabase = Settings(_env_file=None, database_url="postgresql://u:p@host:6543/postgres?sslmode=require")
    assert supabase.database_url_resolved == "postgresql+asyncpg://u:p@host:6543/postgres?ssl=require"


def test_voice_providers_need_their_settings():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, voice_clone_provider="elevenlabs")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, voice_provider="vieneu")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, voice_provider="gemini", tts_model="x")
    assert Settings(_env_file=None, voice_clone_provider="vieneu", vieneu_url="http://vieneu:8000").vieneu_url


def test_one_vieneu_server_serves_both_voices():
    from src.container import build_voice

    voice = build_voice(
        Settings(_env_file=None, voice_provider="vieneu", voice_clone_provider="vieneu", vieneu_url="http://v:8000")
    )
    assert voice.natural is voice.clone and voice.clone.name == "vieneu"

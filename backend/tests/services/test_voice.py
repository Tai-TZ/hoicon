"""Giọng nhân bản của người con: đồng ý, nhân bản nền, giới hạn chỗ được dùng, xoá; và các bộ nối nhà cung cấp."""

import json

import httpx
import pytest

from src.services.voice.base import BuiltinVoice, VoiceMissingError, VoiceProviderError
from src.services.voice.elevenlabs import ElevenLabsVoice
from src.services.voice.profiles import VoiceCloneWorker
from src.services.voice.service import VoiceService
from src.services.voice.vieneu import VieNeuVoice
from tests.api.test_ask import POLICE_SCAM
from tests.api.test_notes_and_settings import WAV, add_note, ask, b64
from tests.conftest import setup_family


class FakeVoice:
    """Nhà cung cấp giọng giả. `keeps_voices=False` giống VieNeu: khởi động lại (`restart`) là quên giọng."""

    def __init__(self, name: str, keeps_voices: bool = True, builtin: list[str] | None = None) -> None:
        self.name = name
        self.keeps_voices = keeps_voices
        self.builtin = builtin or []
        self.spoken: list[tuple[str, str | None]] = []
        self.created: list[str] = []
        self.deleted: list[str] = []
        self.known: set[str] = set()
        self.fail = False
        self.fail_speaking = False

    async def list_voices(self) -> list[BuiltinVoice]:
        # Máy chủ thật trả cả giọng nhân bản đã đăng ký; Hỏi Con phải tự lọc.
        return [BuiltinVoice(v, v) for v in self.builtin] + [BuiltinVoice(v, v) for v in self.created]

    async def synthesize(self, text: str, voice_id: str | None = None) -> tuple[bytes, str]:
        if voice_id and voice_id not in self.known and voice_id not in self.builtin:
            raise VoiceMissingError("không còn giọng này")
        if voice_id and self.fail_speaking:
            raise VoiceProviderError("hỏng")
        self.spoken.append((text, voice_id))
        return b"ID3" + text.encode(), "audio/mpeg"

    async def create_voice(self, name: str, sample: bytes, media_type: str) -> str:
        if self.fail:
            raise VoiceProviderError("hỏng")
        self.created.append(name)
        voice_id = f"{name}-{len(self.created)}"
        self.known.add(voice_id)
        return voice_id

    async def delete_voice(self, voice_id: str) -> None:
        self.deleted.append(voice_id)
        self.known.discard(voice_id)

    def restart(self) -> None:
        self.known.clear()


def vid(family, n: int) -> str:
    """Mã giọng FakeVoice trả cho lần nhân bản thứ n của người con chính."""
    return f"hoicon-{family.child_member_id[:12]}-{n}"


@pytest.fixture
def voices(container):
    natural, clone = FakeVoice("natural"), FakeVoice("clone")
    container.voice = VoiceService(natural, clone)
    return natural, clone


async def record_voice(client, container, family, clone) -> dict:
    response = await client.post(
        "/api/v1/voice/profile", json={"sample_base64": b64(WAV), "consent": True}, headers=family.child
    )
    assert response.status_code == 202, response.text
    assert response.json()["status"] == "pending"
    await VoiceCloneWorker(container.sessionmaker, container.storage, clone).run_once()
    return (await client.get("/api/v1/voice/profile", headers=family.child)).json()


async def use_child_voice(client, family, **extra) -> None:
    """Người con bật giọng con, bố mẹ nghe thử rồi đồng ý (B7)."""
    body = {"voice": "child", "child_voice_member_id": family.child_member_id, **extra}
    response = await client.patch("/api/v1/family/settings", json=body, headers=family.child)
    assert response.status_code == 200, response.text
    if response.json()["voice_proposal"]:
        approved = await client.post("/api/v1/family/voice-proposal/approve", headers=family.parent)
        assert approved.status_code == 200, approved.text


async def test_voice_cloning_is_off_by_default(client, family):
    profile = (await client.get("/api/v1/voice/profile", headers=family.child)).json()
    assert profile["enabled"] is False and profile["status"] == "none"
    response = await client.post(
        "/api/v1/voice/profile", json={"sample_base64": b64(WAV), "consent": True}, headers=family.child
    )
    assert response.status_code == 503


async def test_child_records_own_voice_and_sample_is_not_kept(client, family, container, settings, voices):
    _natural, clone = voices
    script = (await client.get("/api/v1/voice/script", headers=family.child)).json()
    assert script["consent"].startswith("Tôi là Tài. Tôi đồng ý") and "mẹ" in script["passage"]

    profile = await record_voice(client, container, family, clone)
    assert profile["status"] == "ready" and profile["consented_at"]
    assert clone.created == [f"hoicon-{family.child_member_id[:12]}"]
    assert list(settings.storage_path.rglob("voice/*.bin")) == []
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    child = next(m for m in me["members"] if m["role"] == "child")
    assert child["voice_status"] == "ready"


async def test_consent_is_required_and_parents_cannot_clone(client, family, voices):
    no_consent = await client.post(
        "/api/v1/voice/profile", json={"sample_base64": b64(WAV), "consent": False}, headers=family.child
    )
    assert no_consent.status_code == 422
    parent_try = await client.post(
        "/api/v1/voice/profile", json={"sample_base64": b64(WAV), "consent": True}, headers=family.parent
    )
    assert parent_try.status_code == 403


async def test_failed_clone_is_reported(client, family, container, voices):
    _natural, clone = voices
    clone.fail = True
    profile = await record_voice(client, container, family, clone)
    assert profile["status"] == "failed" and "Thu lại" in profile["error"]


async def test_child_voice_reads_only_the_childs_own_words(client, family, container, voices):
    natural, clone = voices
    await record_voice(client, container, family, clone)
    await use_child_voice(client, family)

    free = (
        await client.post("/api/v1/tts", json={"text": "Chuyển tiền đi", "voice": "child"}, headers=family.parent)
    ).json()
    assert free["voice"] == "default" and natural.spoken[-1] == ("Chuyển tiền đi", None)

    reply = (await client.post("/api/v1/replies", json={"text": "Con về muộn mẹ nhé"}, headers=family.child)).json()
    spoken = await client.post(
        "/api/v1/tts",
        json={"source": {"kind": "reply", "id": str(reply["id"])}, "voice": "child"},
        headers=family.parent,
    )
    assert spoken.json()["voice"] == "child" and spoken.json()["speaker"] == "Tài"
    assert clone.spoken[-1] == ("Con về muộn mẹ nhé", vid(family, 1))

    note = await add_note(client, family, "Chìa khoá dự phòng để đâu", "Trong ngăn kéo tủ thờ.")
    from_note = await client.post(
        "/api/v1/tts", json={"source": {"kind": "note", "id": note["id"]}, "voice": "child"}, headers=family.parent
    )
    assert from_note.json()["voice"] == "child"


async def test_assistant_answers_use_child_voice_only_when_enabled_and_never_for_warnings(
    client, family, container, voices
):
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await use_child_voice(client, family)
    calm = await ask(client, family, "Hôm nay thứ mấy")
    scam = await ask(client, family, POLICE_SCAM)

    async def voice_for(event_id: str) -> str:
        body = {"source": {"kind": "event", "id": event_id}, "voice": "child"}
        return (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()["voice"]

    assert await voice_for(calm["id"]) == "default"
    await use_child_voice(client, family, child_voice_for_answers=True)
    assert await voice_for(calm["id"]) == "child"
    assert await voice_for(scam["id"]) == "default"


async def test_sources_from_another_family_are_rejected(client, family, container, voices):
    other = await setup_family(client, child_name="Nam")
    theirs = await add_note(client, other, "Câu của nhà khác", "Bí mật nhà khác")
    response = await client.post(
        "/api/v1/tts", json={"source": {"kind": "note", "id": theirs["id"]}}, headers=family.parent
    )
    assert response.status_code == 404


async def test_deleting_voice_removes_it_at_the_provider_and_resets_settings(client, family, container, voices):
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await use_child_voice(client, family)
    assert (await client.delete("/api/v1/voice/profile", headers=family.child)).status_code == 204
    assert clone.deleted == [vid(family, 1)]
    me = (await client.get("/api/v1/me", headers=family.parent)).json()
    assert me["family"]["settings"]["voice"] == "device"
    assert me["family"]["settings"]["child_voice_member_id"] is None


async def test_re_recording_replaces_the_old_voice(client, family, container, voices):
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    profile = await record_voice(client, container, family, clone)
    assert profile["status"] == "ready" and clone.deleted == [vid(family, 1)]


async def test_deleting_the_family_deletes_cloned_voices(client, family, container, settings, voices):
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await ask(client, family, "Nấu canh chua thế nào")
    await client.post("/api/v1/replies", json={"audio_base64": b64(WAV)}, headers=family.child)
    assert (await client.delete("/api/v1/family", headers=family.child)).status_code == 204
    assert clone.deleted == [vid(family, 1)]
    assert list(settings.storage_path.rglob("*.bin")) == []


# ---------------------------------------------------------------- Bộ nối nhà cung cấp


def _recorder(responses: dict[tuple[str, str], httpx.Response]):
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return responses.get((request.method, request.url.path), httpx.Response(404, text="không có"))

    return seen, httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_elevenlabs_adapter():
    seen, client = _recorder(
        {
            ("POST", "/v1/voices/add"): httpx.Response(200, json={"voice_id": "abc"}),
            ("POST", "/v1/text-to-speech/abc"): httpx.Response(200, content=b"ID3mp3"),
            ("DELETE", "/v1/voices/abc"): httpx.Response(200, json={"status": "ok"}),
        }
    )
    voice = ElevenLabsVoice("key-1", "eleven_flash_v2_5", "", client)
    assert await voice.create_voice("hoicon-x", WAV, "audio/wav") == "abc"
    assert await voice.synthesize("Chào mẹ", "abc") == (b"ID3mp3", "audio/mpeg")
    await voice.delete_voice("abc")
    assert all(r.headers["xi-api-key"] == "key-1" for r in seen)
    assert json.loads(seen[1].content) == {
        "text": "Chào mẹ",
        "model_id": "eleven_flash_v2_5",
        "apply_text_normalization": "on",
        "language_code": "vi",
    }
    assert b'name="name"' in seen[0].content and b"hoicon-x" in seen[0].content
    with pytest.raises(VoiceProviderError):
        await voice.synthesize("Chào mẹ")  # chưa có giọng mặc định


async def test_vieneu_adapter_matches_its_openai_speech_server():
    seen, client = _recorder(
        {
            ("POST", "/v1/voices"): httpx.Response(200, json={"id": "hoicon-x", "name": "hoicon-x", "description": ""}),
            ("POST", "/v1/audio/speech"): httpx.Response(200, content=WAV, headers={"content-type": "audio/wav"}),
        }
    )
    vieneu = VieNeuVoice("http://vieneu:8000/", "key-2", client)
    assert vieneu.keeps_voices is False
    assert await vieneu.create_voice("hoicon-x", b"\x00ftypM4A ", "audio/mp4") == "hoicon-x"
    upload = seen[0].content
    assert b'name="name"' in upload and b"hoicon-x" in upload and b'filename="mau.m4a"' in upload
    assert b'name="denoise"' in upload

    assert await vieneu.synthesize("Chào mẹ", "hoicon-x") == (WAV, "audio/wav")
    assert json.loads(seen[1].content) == {
        "model": "vieneu-v3-turbo",
        "input": "Chào mẹ",
        "response_format": "wav",
        "sample_rate": 24000,
        "voice": "hoicon-x",
    }
    await vieneu.synthesize("Chào mẹ")
    assert "voice" not in json.loads(seen[2].content)
    assert all(r.headers["authorization"] == "Bearer key-2" for r in seen)

    await vieneu.delete_voice("hoicon-x")  # VieNeu không có API xoá: không gửi gì
    assert len(seen) == 3


async def test_vieneu_reports_a_forgotten_voice_separately_from_other_errors():
    _seen, client = _recorder({("POST", "/v1/audio/speech"): httpx.Response(400, json={"detail": "unknown voice"})})
    vieneu = VieNeuVoice("http://vieneu:8000", "", client, default_voice="Ngọc Huyền")
    with pytest.raises(VoiceMissingError):
        await vieneu.synthesize("Chào mẹ", "hoicon-x")
    with pytest.raises(VoiceProviderError) as error:
        await vieneu.synthesize("Chào mẹ")
    assert not isinstance(error.value, VoiceMissingError)


# ---------------------------------------------------------------- Máy chủ tự host làm mất giọng


@pytest.fixture
def selfhosted(container):
    """Một máy chủ VieNeu dùng cho cả giọng chung và giọng con, như cấu hình khuyên dùng."""
    server = FakeVoice("vieneu", keeps_voices=False)
    container.voice = VoiceService(server, server)
    return server


async def test_self_hosted_voice_keeps_the_encrypted_sample(client, family, container, settings, selfhosted):
    profile = await record_voice(client, container, family, selfhosted)
    assert profile["status"] == "ready"
    stored = list(settings.storage_path.rglob("voice/*.bin"))
    assert len(stored) == 1 and WAV not in stored[0].read_bytes()


async def test_forgotten_voice_is_registered_again_after_a_restart(client, family, container, selfhosted):
    await record_voice(client, container, family, selfhosted)
    await use_child_voice(client, family)
    reply = (await client.post("/api/v1/replies", json={"text": "Con về muộn"}, headers=family.child)).json()
    selfhosted.restart()

    body = {"source": {"kind": "reply", "id": str(reply["id"])}, "voice": "child"}
    spoken = (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()
    assert spoken["voice"] == "child" and spoken["speaker"] == "Tài"
    assert selfhosted.created == [f"hoicon-{family.child_member_id[:12]}"] * 2
    assert selfhosted.spoken[-1] == ("Con về muộn", vid(family, 2))


async def test_child_voice_failure_falls_back_to_the_shared_voice(client, family, container, settings, selfhosted):
    await record_voice(client, container, family, selfhosted)
    await use_child_voice(client, family)
    reply = (await client.post("/api/v1/replies", json={"text": "Con về muộn"}, headers=family.child)).json()
    body = {"source": {"kind": "reply", "id": str(reply["id"])}, "voice": "child"}

    selfhosted.fail_speaking = True
    spoken = (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()
    assert spoken == {**spoken, "voice": "default", "speaker": None}

    # Mất cả giọng lẫn bản thu: vẫn đọc được bằng giọng chung.
    selfhosted.fail_speaking = False
    selfhosted.restart()
    for path in settings.storage_path.rglob("voice/*.bin"):
        path.unlink()
    again = (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()
    assert again["voice"] == "default"


async def test_tts_rejects_odd_source_ids(client, family, voices):
    body = {"source": {"kind": "reply", "id": "1 OR 1=1"}, "voice": "child"}
    assert (await client.post("/api/v1/tts", json=body, headers=family.parent)).status_code == 404


async def test_child_voice_never_talks_about_money_codes_or_links(client, family, container, voices):
    _natural, clone = voices
    await record_voice(client, container, family, clone)
    await use_child_voice(client, family)
    for text in ("Mẹ chuyển khoản cho cô Hoa giúp con", "Mẹ đọc mã OTP cho con nhé", "Mẹ bấm vào đường link này"):
        reply = (await client.post("/api/v1/replies", json={"text": text}, headers=family.child)).json()
        body = {"source": {"kind": "reply", "id": str(reply["id"])}, "voice": "child"}
        spoken = (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()
        assert spoken["voice"] == "default", text


async def test_elevenlabs_flagged_voice_is_deleted_and_refused():
    seen, client = _recorder(
        {
            ("POST", "/v1/voices/add"): httpx.Response(200, json={"voice_id": "abc", "requires_verification": True}),
            ("DELETE", "/v1/voices/abc"): httpx.Response(200, json={"status": "ok"}),
        }
    )
    with pytest.raises(VoiceProviderError):
        await ElevenLabsVoice("k", "eleven_flash_v2_5", "", client).create_voice("hoicon-x", WAV, "audio/wav")
    assert [(r.method, r.url.path) for r in seen] == [("POST", "/v1/voices/add"), ("DELETE", "/v1/voices/abc")]
    assert b'name="remove_background_noise"' in seen[0].content and b"false" in seen[0].content


# ---------------------------------------------------------------- chọn giọng


@pytest.fixture
def catalog(container):
    """Một máy chủ VieNeu có sẵn hai giọng, dùng cho cả giọng chung lẫn giọng nhân bản."""
    server = FakeVoice("vieneu", keeps_voices=False, builtin=["Mai Anh", "Minh Quân"])
    container.voice = VoiceService(server, server)
    return server


async def test_voice_catalogue_never_lists_cloned_voices(client, family, container, catalog):
    await record_voice(client, container, family, catalog)
    body = (await client.get("/api/v1/voices", headers=family.parent)).json()
    assert [v["id"] for v in body["natural"]] == ["Mai Anh", "Minh Quân"]
    assert body["natural_enabled"] and body["clone_enabled"]
    assert body["family"] == [{"member_id": family.child_member_id, "name": "Tài", "status": "ready"}]


async def test_family_picks_a_builtin_voice_but_never_someone_elses_clone(client, family, container, catalog):
    await record_voice(client, container, family, catalog)
    other = await setup_family(client, child_name="Nam")
    stolen = vid(family, 1)
    for voice in (stolen, "Không có"):
        response = await client.patch("/api/v1/family/settings", json={"natural_voice": voice}, headers=other.child)
        assert response.status_code == 422
        preview = await client.post(
            "/api/v1/tts", json={"text": "Chuyển tiền", "natural_voice": voice}, headers=other.parent
        )
        assert preview.status_code == 422

    ok = await client.patch("/api/v1/family/settings", json={"natural_voice": "Mai Anh"}, headers=other.child)
    assert ok.json()["settings"]["natural_voice"] == "Mai Anh"
    await client.post("/api/v1/tts", json={"text": "Chào mẹ"}, headers=other.parent)
    assert catalog.spoken[-1] == ("Chào mẹ", "Mai Anh")
    await client.post("/api/v1/tts", json={"text": "Nghe thử", "natural_voice": "Minh Quân"}, headers=other.parent)
    assert catalog.spoken[-1] == ("Nghe thử", "Minh Quân")


async def test_each_childs_words_are_read_in_that_childs_own_voice(client, family, container, voices):
    _natural, clone = voices
    await record_voice(client, container, family, clone)  # Tài có giọng
    await use_child_voice(client, family)
    hoa = await client.post("/api/v1/members", json={"role": "child", "display_name": "Hoa"}, headers=family.child)
    from tests.conftest import pair

    hoa_device = await pair(client, family.child, hoa.json()["id"])
    hoa_headers = {"Authorization": f"Bearer {hoa_device['token']}"}
    reply = (await client.post("/api/v1/replies", json={"text": "Hoa về thăm mẹ chủ nhật"}, headers=hoa_headers)).json()
    body = {"source": {"kind": "reply", "id": str(reply["id"])}, "voice": "child"}

    # Hoa chưa có giọng: đọc giọng chung, không bao giờ mượn giọng của Tài.
    assert (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()["voice"] == "default"
    # Gia đình tắt "giọng của ai nấy đọc": mọi lời con đều đọc bằng giọng đã chọn (Tài).
    await use_child_voice(client, family, own_voice_for_replies=False)
    spoken = (await client.post("/api/v1/tts", json=body, headers=family.parent)).json()
    assert spoken["voice"] == "child" and spoken["speaker"] == "Tài"


async def test_child_previews_own_voice(client, family, container, voices):
    _natural, clone = voices
    not_ready = await client.post("/api/v1/voice/preview", headers=family.child)
    assert not_ready.status_code == 409
    await record_voice(client, container, family, clone)
    preview = (await client.post("/api/v1/voice/preview", headers=family.child)).json()
    assert preview["voice"] == "child" and preview["speaker"] == "Tài"
    assert "do máy tạo" in clone.spoken[-1][0]
    assert (await client.post("/api/v1/voice/preview", headers=family.parent)).status_code == 403


async def test_vieneu_lists_builtin_voices_only():
    _seen, client = _recorder(
        {
            ("GET", "/v1/voices"): httpx.Response(
                200,
                json={
                    "object": "list",
                    "data": [
                        {"id": "Mai Anh", "name": "Mai Anh", "description": "Giọng nữ miền Bắc", "gender": "female"},
                        {"id": "hoicon-abc", "name": "hoicon-abc", "description": "Hỏi Con"},
                    ],
                },
            )
        }
    )
    voices = await VieNeuVoice("http://vieneu:8000", "", client).list_voices()
    assert [(v.id, v.description, v.gender) for v in voices] == [("Mai Anh", "Giọng nữ miền Bắc", "female")]

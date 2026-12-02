"""Giọng nhân bản của người con.

Nguyên tắc an toàn (kẻ lừa đảo ở Việt Nam đang giả giọng người thân, nên app không được dạy bố mẹ tin một giọng quen):
- Chỉ chính người con tự thu và đồng ý cho giọng của mình; không ai thu hộ được.
- Giọng con chỉ đọc lời con đã viết (câu trả lời, lời dặn), hoặc câu trả lời thường nếu gia đình bật.
  Không bao giờ đọc cảnh báo Đỏ, lừa đảo, cấp cứu, và không đọc câu tuỳ ý client gửi lên (xem api/routes/voice.py).
- Máy bố mẹ luôn ghi rõ "giọng do máy tạo" khi phát.
- Nhà cung cấp tự giữ giọng (ElevenLabs) thì xoá bản thu gốc ngay khi nhân bản xong. Model tự host chỉ cần
  vài giây mẫu và làm mất giọng khi khởi động lại (VieNeu), nên giữ bản thu đã mã hoá để đăng ký lại.
- Xoá giọng thì xoá bản thu và xoá ở nhà cung cấp (nếu nhà cung cấp có API xoá).
"""

import logging
from datetime import datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.clock import utcnow
from src.db.models import Family, Member, VoiceProfile
from src.services.settings import FamilySettings
from src.services.storage import FileStorage
from src.services.titles import Titles
from src.services.voice.base import CLONE_PREFIX, CloneProvider, VoiceProviderError

logger = logging.getLogger(__name__)

MIN_SECONDS = 20
MAX_SECONDS = 120
STUCK_AFTER = timedelta(minutes=10)
FAILED = "Chưa tạo được giọng từ bản thu này. Thu lại ở chỗ yên tĩnh, đọc rõ và đủ đoạn văn nhé."


def consent_sentence(name: str, titles: Titles) -> str:
    return (
        f"Tôi là {name}. Tôi đồng ý cho Hỏi Con dùng giọng của tôi để đọc lời nhắn của tôi cho {titles.parent} "
        "nghe trong gia đình mình."
    )


def passage(titles: Titles) -> str:
    p, c = titles.parent, titles.child
    return (
        f"{titles.Parent} ơi, {c} đây. Hôm nay trời mát, {p} nhớ uống thuốc sau bữa sáng và đi bộ một vòng cho khoẻ. "
        f"Nếu có ai gọi điện bảo chuyển tiền hay đọc mã số, {p} đừng làm theo, cứ gọi cho {c} trước. "
        f"Tối nay {c} bận họp, có gì {p} hỏi Hỏi Con hoặc nhắn lại, xong việc {c} sẽ trả lời ngay. "
        f"{titles.Parent} muốn ăn gì, cần mua gì thì nói với {c} nhé."
    )


def sample_key(family_id: str, member_id: str) -> str:
    return f"families/{family_id}/voice/{member_id}"


def voice_name(member_id: str) -> str:
    # Cố định theo người: đăng ký lại sau khi máy chủ giọng khởi động lại vẫn ra cùng một tên.
    return f"{CLONE_PREFIX}{member_id[:12]}"


def preview_sentence(titles: Titles, name: str) -> str:
    return (
        f"{titles.Parent} ơi, {titles.child} {name} đây. Đây là giọng của {titles.child} do máy tạo, "
        f"để đọc lời nhắn của {titles.child} cho {titles.parent} nghe."
    )


async def get_profile(session: AsyncSession, member_id: str) -> VoiceProfile | None:
    return await session.scalar(select(VoiceProfile).where(VoiceProfile.member_id == member_id))


async def save_sample(
    session: AsyncSession,
    storage: FileStorage,
    clone: CloneProvider,
    member: Member,
    consent_text: str,
    sample: bytes,
    media_type: str,
) -> VoiceProfile:
    """Lưu bản thu (đã mã hoá) và xếp hàng nhân bản. Thu lại thì xoá giọng cũ ở nhà cung cấp trước."""
    now = utcnow()
    profile = await get_profile(session, member.id)
    if profile is None:
        profile = VoiceProfile(family_id=member.family_id, member_id=member.id, provider=clone.name)
        session.add(profile)
    elif profile.provider_voice_id:
        await _delete_provider_voice(clone, profile)
    key = sample_key(member.family_id, member.id)
    await storage.put(key, sample)
    profile.provider = clone.name
    profile.status = "pending"
    profile.provider_voice_id = None
    profile.sample_key = key
    profile.sample_type = media_type
    profile.consent_text = consent_text
    profile.consented_at = now
    profile.approved_at = None  # bản thu mới: bố mẹ phải nghe và đồng ý lại
    profile.error = None
    profile.updated_at = now
    await _drop_proposal_for(session, member.family_id, member.id)
    return profile


async def _drop_proposal_for(session: AsyncSession, family_id: str, member_id: str) -> None:
    """Đề xuất đang chờ nói về giọng của người này thì bỏ: bố mẹ không đồng ý một bản thu chưa nghe."""
    from src.services.voice_proposals import mentions_member

    family = await session.get(Family, family_id)
    if family is not None and mentions_member(family, member_id):
        family.voice_proposal = None


async def _delete_provider_voice(clone: CloneProvider | None, profile: VoiceProfile) -> None:
    if not profile.provider_voice_id:
        return
    if clone is None or clone.name != profile.provider:
        logger.warning(
            "Không xoá được giọng %s ở %s: server đang không dùng nhà cung cấp đó", profile.id, profile.provider
        )
        return
    try:
        await clone.delete_voice(profile.provider_voice_id)
    except Exception:
        # Vẫn xoá phía mình; ghi log để người vận hành xoá tay ở nhà cung cấp.
        logger.exception("Xoá giọng ở nhà cung cấp lỗi, profile=%s", profile.id)


async def delete_profile(
    session: AsyncSession, storage: FileStorage, clone: CloneProvider | None, profile: VoiceProfile
) -> None:
    await _delete_provider_voice(clone, profile)
    if profile.sample_key:
        await storage.delete(profile.sample_key)
    family = await session.get(Family, profile.family_id)
    await _drop_proposal_for(session, profile.family_id, profile.member_id)
    if family is not None:
        settings = FamilySettings.load(family.settings)
        if settings.child_voice_member_id == profile.member_id:
            family.settings = settings.model_copy(
                update={"voice": "device", "child_voice_member_id": None}
            ).model_dump()
    await session.delete(profile)


async def voice_of(session: AsyncSession, member_id: str | None, clone: CloneProvider | None) -> VoiceProfile | None:
    """Giọng nhân bản đang dùng được của một người (đúng nhà cung cấp hiện tại)."""
    if clone is None or not member_id:
        return None
    return await session.scalar(
        select(VoiceProfile).where(
            VoiceProfile.member_id == member_id,
            VoiceProfile.status == "ready",
            VoiceProfile.provider == clone.name,
            VoiceProfile.provider_voice_id.is_not(None),
        )
    )


async def choose_voice(
    session: AsyncSession, settings: FamilySettings, clone: CloneProvider | None, author_id: str | None
) -> tuple[VoiceProfile, str] | None:
    """Giọng con dùng để đọc: lời của người con nào thì giọng người đó (nếu gia đình bật và người đó có giọng),
    còn lại là giọng gia đình đã chọn. Không bao giờ đọc lời người này bằng giọng người khác."""
    if settings.voice != "child":
        return None
    if author_id and settings.own_voice_for_replies:
        member_id = author_id
    else:
        member_id = settings.child_voice_member_id
    profile = await voice_of(session, member_id, clone)
    if profile is None or profile.approved_at is None:  # bố mẹ chưa đồng ý bản thu này
        return None
    member = await session.get(Member, profile.member_id)
    return profile, member.display_name if member else ""


async def reregister(storage: FileStorage, clone: CloneProvider, profile: VoiceProfile) -> str:
    """Nhà cung cấp làm mất giọng (máy chủ tự host khởi động lại): đăng ký lại từ bản thu đã giữ."""
    sample = await storage.get(profile.sample_key) if profile.sample_key else None
    if sample is None:
        raise VoiceProviderError("Không còn bản thu để đăng ký lại giọng")
    profile.provider_voice_id = await clone.create_voice(
        voice_name(profile.member_id), sample, profile.sample_type or ""
    )
    profile.updated_at = utcnow()
    return profile.provider_voice_id


class VoiceCloneWorker:
    """Chạy trong vòng nền: nhân bản các bản thu đang chờ. Bản ghi nằm trong bảng nên khởi động lại không mất."""

    def __init__(
        self, sessionmaker: async_sessionmaker[AsyncSession], storage: FileStorage, clone: CloneProvider
    ) -> None:
        self.sessionmaker = sessionmaker
        self.storage = storage
        self.clone = clone

    async def run_once(self, now: datetime | None = None) -> int:
        now = now or utcnow()
        async with self.sessionmaker() as session:
            due = (
                await session.scalars(
                    select(VoiceProfile)
                    .where(
                        or_(
                            VoiceProfile.status == "pending",
                            # Tiến trình chết giữa chừng: làm lại.
                            (VoiceProfile.status == "processing") & (VoiceProfile.updated_at < now - STUCK_AFTER),
                        )
                    )
                    .limit(3)
                )
            ).all()
            for profile in due:
                profile.status = "processing"
                profile.updated_at = now
            await session.commit()
            for profile in due:
                await self._clone(session, profile, now)
                await session.commit()
            return len(due)

    async def _clone(self, session: AsyncSession, profile: VoiceProfile, now: datetime) -> None:
        sample = await self.storage.get(profile.sample_key) if profile.sample_key else None
        try:
            if sample is None:
                raise RuntimeError("Không còn bản thu")
            voice_id = await self.clone.create_voice(
                f"hoicon-{profile.member_id[:12]}", sample, profile.sample_type or ""
            )
        except Exception:
            logger.exception("Nhân bản giọng lỗi, profile=%s", profile.id)
            profile.status = "failed"
            profile.error = FAILED
        else:
            profile.status = "ready"
            profile.provider_voice_id = voice_id
            profile.error = None
            # Giữ ít dữ liệu sinh trắc nhất có thể: nhà cung cấp tự giữ giọng thì xoá bản thu gốc.
            if self.clone.keeps_voices and profile.sample_key:
                await self.storage.delete(profile.sample_key)
                profile.sample_key = None
            from src.services.voice_proposals import after_clone

            await after_clone(session, profile, now)
        profile.updated_at = now

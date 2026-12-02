"""Con đề xuất, bố mẹ đồng ý (B7): giọng đọc mới trên máy bố mẹ, nhất là giọng nhân bản, phải được bố mẹ đồng ý.

Hai việc cần bố mẹ đồng ý:
- Người con đổi cài đặt làm bố mẹ nghe một giọng khác: giọng tự nhiên khác, bật giọng nhân bản, giọng con đọc ở
  nhiều chỗ hơn. Quay về giọng của máy hay bớt dùng giọng con thì áp dụng ngay vì an toàn hơn.
- Một bản thu giọng chưa được bố mẹ nghe (vừa thu, hoặc thu lại) sắp được dùng. Đồng ý ghi theo từng bản thu
  (`VoiceProfile.approved_at`), thu lại là phải hỏi lại.

Tài khoản của con có bị chiếm thì kẻ gian cũng không lặng lẽ cho máy bố mẹ đọc bằng một "giọng con" mới.
Mỗi gia đình có tối đa một đề xuất; đề xuất mới thay đề xuất cũ.
"""

from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import AlertDelivery, Family, Member, VoiceProfile
from src.services.settings import FamilySettings
from src.services.titles import Titles

VOICE_FIELDS = ("voice", "child_voice_member_id", "child_voice_for_answers", "natural_voice", "own_voice_for_replies")


def _mode_needs_approval(current: FamilySettings, updated: FamilySettings) -> bool:
    if updated.voice == "device":
        return False
    if updated.voice != current.voice:
        return True
    if updated.voice == "natural":
        return updated.natural_voice != current.natural_voice
    return (
        updated.child_voice_member_id != current.child_voice_member_id
        or (updated.child_voice_for_answers and not current.child_voice_for_answers)
        or (updated.own_voice_for_replies and not current.own_voice_for_replies)
    )


def heard_voices(settings: FamilySettings, ready: dict[str, VoiceProfile]) -> list[str]:
    """Những người con mà bố mẹ sẽ nghe giọng nhân bản, theo cài đặt này."""
    if settings.voice != "child":
        return []
    heard = [settings.child_voice_member_id] if settings.child_voice_member_id in ready else []
    if settings.own_voice_for_replies:
        heard += [member_id for member_id in ready if member_id not in heard]
    return heard


def voice_changes(current: FamilySettings, updated: FamilySettings) -> dict[str, Any]:
    now, new = current.model_dump(), updated.model_dump()
    return {field: new[field] for field in VOICE_FIELDS if new[field] != now[field]}


def keep_voice(current: FamilySettings, updated: FamilySettings) -> FamilySettings:
    """Các cài đặt khác áp dụng ngay; phần giọng giữ như cũ tới khi bố mẹ đồng ý."""
    return updated.model_copy(update={field: getattr(current, field) for field in VOICE_FIELDS})


async def ready_voices(session: AsyncSession, family_id: str) -> dict[str, VoiceProfile]:
    rows = await session.scalars(
        select(VoiceProfile).where(VoiceProfile.family_id == family_id, VoiceProfile.status == "ready")
    )
    return {profile.member_id: profile for profile in rows}


def _names(ids: list[str], members: list[Member]) -> str:
    names = {m.id: m.display_name for m in members}
    found = [names[i] for i in ids if i in names]
    return found[0] if len(found) == 1 else ", ".join(found[:-1]) + " và " + found[-1] if found else ""


def describe(target: FamilySettings, heard: list[str], new: list[str], members: list[Member], titles: Titles) -> str:
    """Một đoạn ngắn cho bố mẹ, đọc to được: giọng mới là giọng gì, đọc những gì."""
    if target.voice == "natural":
        return f"Đọc câu trả lời bằng một giọng đọc tự nhiên mới {titles.child} chọn cho {titles.parent}."
    parts = []
    if new:
        parts.append(f"{_names(new, members)} vừa thu giọng")
    parts.append(f"Đọc lời {titles.child} dặn và nhắn bằng giọng do máy tạo từ giọng thật của {_names(heard, members)}")
    if target.child_voice_for_answers:
        parts.append("Cả câu trả lời thường cũng đọc bằng giọng đó")
    parts.append("Cảnh báo lừa đảo, cấp cứu và chuyện tiền bạc vẫn đọc bằng giọng máy")
    return ". ".join(parts) + "."


def propose(
    family: Family,
    proposer: Member,
    members: list[Member],
    ready: dict[str, VoiceProfile],
    current: FamilySettings,
    target: FamilySettings,
    titles: Titles,
    now: datetime,
) -> list[AlertDelivery] | None:
    """Cần bố mẹ đồng ý thì lưu đề xuất (thay đề xuất cũ) và trả các thông báo cho bố mẹ; không cần thì trả None."""
    heard = heard_voices(target, ready)
    new = [member_id for member_id in heard if ready[member_id].approved_at is None]
    if not new and not _mode_needs_approval(current, target):
        return None
    summary = describe(target, heard, new, members, titles)
    family.voice_proposal = {
        "changes": voice_changes(current, target),
        "voices": new,
        "summary": summary,
        "proposed_by": proposer.id,
        "proposed_by_name": proposer.display_name,
        "created_at": now.isoformat(),
    }
    return [
        AlertDelivery(
            family_id=family.id,
            member_id=parent.id,
            event_id=None,
            channel="push",
            kind="voice_proposal",
            title=f"{proposer.display_name} muốn đổi giọng đọc",
            body=f"{summary} {titles.Parent} mở Hỏi Con để nghe thử rồi đồng ý nhé.",
            data={"type": "voice_proposal"},
            urgent=False,
        )
        for parent in members
        if parent.role == "parent"
    ]


def proposed_settings(family: Family) -> FamilySettings | None:
    proposal = family.voice_proposal
    if not proposal:
        return None
    current = FamilySettings.load(family.settings)
    return FamilySettings.model_validate({**current.model_dump(), **proposal.get("changes", {})})


def approve_voices(family: Family, ready: dict[str, VoiceProfile], now: datetime) -> None:
    for member_id in (family.voice_proposal or {}).get("voices", []):
        profile = ready.get(member_id)
        if profile is not None and profile.approved_at is None:
            profile.approved_at = now


def answer_delivery(family: Family, approved: bool, members: list[Member], titles: Titles) -> AlertDelivery | None:
    """Báo người con đã đề xuất (nếu người đó còn trong gia đình)."""
    proposed_by = (family.voice_proposal or {}).get("proposed_by")
    if proposed_by not in {m.id for m in members if m.role == "child"}:
        return None
    return AlertDelivery(
        family_id=family.id,
        member_id=proposed_by,
        event_id=None,
        channel="push",
        kind="voice_answer",
        title=f"{titles.Parent} đồng ý giọng đọc mới" if approved else f"{titles.Parent} muốn giữ giọng đọc cũ",
        body=f"Máy của {titles.parent} giờ đọc bằng giọng mới."
        if approved
        else f"Giọng đọc trên máy của {titles.parent} giữ như cũ.",
        data={"type": "voice_answer", "approved": approved},
        urgent=False,
    )


def mentions_member(family: Family, member_id: str) -> bool:
    proposal = family.voice_proposal or {}
    return (
        member_id in proposal.get("voices", []) or proposal.get("changes", {}).get("child_voice_member_id") == member_id
    )


async def after_clone(session: AsyncSession, profile: VoiceProfile, now: datetime) -> None:
    """Giọng vừa nhân bản xong mà gia đình đang dùng giọng con: hỏi bố mẹ trước khi dùng bản thu mới này."""
    from src.services.families import family_members, titles_for  # families nhập voice.profiles: tránh vòng lặp

    family = await session.get(Family, profile.family_id)
    member = await session.get(Member, profile.member_id)
    if family is None or member is None:
        return
    current = FamilySettings.load(family.settings)
    target = proposed_settings(family) or current
    members = await family_members(session, family.id)
    ready = await ready_voices(session, family.id)
    ready[profile.member_id] = profile
    if profile.member_id not in heard_voices(target, ready):
        return
    deliveries = propose(family, member, members, ready, current, target, titles_for(family, members), now)
    session.add_all(deliveries or [])

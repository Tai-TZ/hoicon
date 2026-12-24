"""Gia đình, thành viên, máy và mã ghép máy."""

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.clock import utcnow
from src.core.security import hash_token, keyed_hash, new_device_token, new_pairing_code
from src.db.models import Device, Family, Member, PairingCode, VoiceProfile
from src.services.storage import FileStorage
from src.services.titles import Titles, title_in_name, together
from src.services.voice import profiles as voice_profiles
from src.services.voice.base import CloneProvider

# Chỉ ghi lại "lần cuối thấy máy" thưa thế này, để mỗi request không phải ghi vào cơ sở dữ liệu.
LAST_SEEN_RESOLUTION = timedelta(minutes=5)


@dataclass
class Auth:
    device: Device
    member: Member
    family: Family

    @property
    def is_child(self) -> bool:
        return self.member.role == "child"


def code_hash(code: str, secret: str, purpose: str) -> str:
    return keyed_hash(code, secret, f"pairing:{purpose}")


async def family_members(session: AsyncSession, family_id: str) -> list[Member]:
    rows = await session.scalars(select(Member).where(Member.family_id == family_id).order_by(Member.created_at))
    return list(rows)


def title_of(family: Family, parent: Member) -> str:
    return parent.title or family.parent_title


def label_of(family: Family, parent: Member, members: list[Member]) -> str:
    """Cách gọi đủ để biết là ai: "mẹ"; nhà có hai người cùng cách gọi (bà nội, bà ngoại) thì kèm tên."""
    title = title_of(family, parent)
    if sum(m.role == "parent" and title_of(family, m) == title for m in members) < 2:
        return title
    return parent.display_name if title_in_name(parent.display_name) else f"{title} {parent.display_name}"


def titles_for(family: Family, members: list[Member], about: str | None = None) -> Titles:
    """Cách xưng hô khi nói với (hoặc về) người có mã `about`.

    Không nói rõ ai, hoặc người đó là con, thì là chuyện chung: nhà có cả bố và mẹ gọi "bố mẹ".
    """
    child = next((m for m in members if m.role == "child"), None)
    parents = [m for m in members if m.role == "parent"]
    subject = [m for m in parents if m.id == about] or parents
    parent = together([title_of(family, m) for m in subject]) or family.parent_title
    return Titles(parent=parent, child=family.child_title, child_name=child.display_name if child else "")


async def members_with_devices(session: AsyncSession, member_ids: list[str]) -> set[str]:
    if not member_ids:
        return set()
    rows = await session.scalars(
        select(Device.member_id).where(Device.member_id.in_(member_ids), Device.revoked_at.is_(None)).distinct()
    )
    return set(rows)


async def voice_statuses(session: AsyncSession, member_ids: list[str]) -> dict[str, str]:
    if not member_ids:
        return {}
    rows = await session.execute(
        select(VoiceProfile.member_id, VoiceProfile.status).where(VoiceProfile.member_id.in_(member_ids))
    )
    return {member_id: status for member_id, status in rows.all()}


async def add_device(session: AsyncSession, member: Member, platform: str) -> str:
    token = new_device_token()
    session.add(Device(member_id=member.id, token_hash=hash_token(token), platform=platform, last_seen_at=utcnow()))
    return token


async def create_family(
    session: AsyncSession,
    *,
    parent_title: str,
    child_title: str,
    child_name: str,
    child_phone: str | None,
    parent_name: str,
    parent_phone: str | None,
    platform: str,
) -> tuple[str, Member, Family]:
    """Người con tạo gia đình trên máy mình. Thành viên bố mẹ được tạo sẵn, chờ ghép máy bằng mã."""
    now = utcnow()
    family = Family(parent_title=parent_title, child_title=child_title)
    session.add(family)
    await session.flush()
    child = Member(
        family_id=family.id, role="child", display_name=child_name, phone=child_phone, consented_at=now, created_at=now
    )
    parent = Member(
        family_id=family.id,
        role="parent",
        display_name=parent_name,
        phone=parent_phone,
        created_at=now + timedelta(microseconds=1),
    )
    session.add_all([child, parent])
    await session.flush()
    token = await add_device(session, child, platform)
    return token, child, family


async def create_code(
    session: AsyncSession, secret: str, member: Member, purpose: str, minutes: int
) -> tuple[str, PairingCode]:
    # Mã cũ chưa dùng của cùng thành viên và mục đích bị huỷ: tại một thời điểm chỉ có một mã còn hiệu lực.
    now = utcnow()
    await session.execute(
        update(PairingCode)
        .where(PairingCode.member_id == member.id, PairingCode.purpose == purpose, PairingCode.used_at.is_(None))
        .values(used_at=now)
    )
    while True:
        code = new_pairing_code()
        hashed = code_hash(code, secret, purpose)
        clash = await session.scalar(
            select(PairingCode.id).where(
                PairingCode.code_hash == hashed, PairingCode.used_at.is_(None), PairingCode.expires_at > now
            )
        )
        if clash is None:
            break
    pairing = PairingCode(
        family_id=member.family_id,
        member_id=member.id,
        purpose=purpose,
        code_hash=hashed,
        expires_at=now + timedelta(minutes=minutes),
    )
    session.add(pairing)
    return code, pairing


async def consume_code(session: AsyncSession, secret: str, code: str, purpose: str) -> PairingCode | None:
    now = utcnow()
    pairing = await session.scalar(
        select(PairingCode).where(
            PairingCode.code_hash == code_hash(code, secret, purpose),
            PairingCode.purpose == purpose,
            PairingCode.used_at.is_(None),
            PairingCode.expires_at > now,
        )
    )
    if pairing is not None:
        pairing.used_at = now
    return pairing


async def authenticate(session: AsyncSession, token: str) -> Auth | None:
    row = (
        await session.execute(
            select(Device, Member, Family)
            .join(Member, Device.member_id == Member.id)
            .join(Family, Member.family_id == Family.id)
            .where(Device.token_hash == hash_token(token), Device.revoked_at.is_(None))
        )
    ).first()
    if row is None:
        return None
    device, member, family = row
    now = utcnow()
    if device.last_seen_at is None or now - device.last_seen_at > LAST_SEEN_RESOLUTION:
        device.last_seen_at = now
        await session.commit()
    return Auth(device, member, family)


async def revoke_device(session: AsyncSession, device_id: str) -> None:
    await session.execute(update(Device).where(Device.id == device_id).values(revoked_at=utcnow(), push_token=None))


async def delete_family(
    session: AsyncSession, storage: FileStorage, family: Family, clone: CloneProvider | None = None
) -> None:
    """Xoá hẳn gia đình: giọng nhân bản ở nhà cung cấp, mọi file trên đĩa, rồi mọi bảng theo ON DELETE CASCADE."""
    profiles = await session.scalars(select(VoiceProfile).where(VoiceProfile.family_id == family.id))
    for profile in profiles:
        await voice_profiles.delete_profile(session, storage, clone, profile)
    await storage.delete_prefix(f"families/{family.id}")
    await session.execute(delete(Family).where(Family.id == family.id))

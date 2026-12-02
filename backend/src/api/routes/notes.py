"""Lời con dặn: người con soạn sẵn câu trả lời (kèm giọng thật nếu muốn) để Hỏi Con trả lời khi con vắng nhà."""

from fastapi import APIRouter, HTTPException, Response

from src.api.deps import AuthDep, ChildDep, ContainerDep, SessionDep, limit_auth
from src.core.clock import utcnow
from src.db.models import FamilyNote
from src.schemas.notes import CloseHintIn, NoteHintOut, NoteHintsOut, NoteIn, NoteOut, NotesOut, NoteUpdate
from src.services import events as event_queries
from src.services import note_hints
from src.services import notes as family_notes
from src.services.families import Auth, family_members
from src.services.media import decode_base64_media
from src.services.storage import detect_audio_type

router = APIRouter(tags=["lời con dặn"])

NOT_FOUND = "Không tìm thấy lời dặn này."


async def _names(session, family_id: str) -> dict[str, str]:
    return {m.id: m.display_name for m in await family_members(session, family_id)}


async def _note(session, auth: Auth, note_id: str) -> FamilyNote:
    note = await family_notes.get(session, auth.family.id, note_id)
    if note is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return note


def _audio(container, data: str | None) -> tuple[bytes, str] | None:
    return decode_base64_media(data, container.settings.max_audio_bytes, detect_audio_type, "Bản thu")


@router.get("/notes", response_model=NotesOut)
async def list_notes(auth: AuthDep, session: SessionDep) -> NotesOut:
    names = await _names(session, auth.family.id)
    return NotesOut(notes=[NoteOut.of(n, names) for n in await family_notes.for_family(session, auth.family.id)])


@router.get("/notes/hints", response_model=NoteHintsOut)
async def list_note_hints(auth: ChildDep, session: SessionDep) -> NoteHintsOut:
    """Chuyện bố mẹ hỏi nhiều lần trong tuần mà chưa có lời dặn, kèm bản nháp câu trả lời nếu có."""
    found = await note_hints.hints(session, auth.family.id, utcnow())
    return NoteHintsOut(
        hints=[
            NoteHintOut(
                question=h.question,
                count=h.count,
                last_asked_at=h.last_asked_at,
                event_ids=[e.id for e in h.events],
                draft_answer=h.draft_answer,
                draft_from=h.draft_from,
            )
            for h in found
        ]
    )


@router.post("/notes/hints/close", status_code=204)
async def close_note_hint(body: CloseHintIn, auth: ChildDep, session: SessionDep) -> Response:
    """Người con bấm "Bỏ qua" một gợi ý: các câu đó không được gợi ý lại."""
    await note_hints.close(session, auth.family.id, body.event_ids, utcnow())
    await session.commit()
    return Response(status_code=204)


@router.post("/notes", status_code=201, response_model=NoteOut, dependencies=[limit_auth("note", 60, 3600)])
async def create_note(body: NoteIn, auth: ChildDep, session: SessionDep, container: ContainerDep) -> NoteOut:
    """Người con viết sẵn câu trả lời cho điều bố mẹ hay hỏi. Có thể kèm bản thu giọng thật."""
    if body.source_event_id and await event_queries.get(session, auth.family.id, body.source_event_id) is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi này.")
    audio = _audio(container, body.audio_base64)
    now = utcnow()
    note = FamilyNote(
        family_id=auth.family.id,
        created_by=auth.member.id,
        source_event_id=body.source_event_id,
        question=body.question,
        answer=body.answer,
        created_at=now,
        updated_at=now,
    )
    session.add(note)
    await session.flush()
    await note_hints.close(session, auth.family.id, body.hint_event_ids, now)
    if audio:
        note.audio_key = f"families/{auth.family.id}/notes/{note.id}"
        note.audio_type = audio[1]
        await container.storage.put(note.audio_key, audio[0])
    await session.commit()
    return NoteOut.of(note, await _names(session, auth.family.id))


@router.put("/notes/{note_id}", response_model=NoteOut)
async def update_note(
    note_id: str, body: NoteUpdate, auth: ChildDep, session: SessionDep, container: ContainerDep
) -> NoteOut:
    note = await _note(session, auth, note_id)
    audio = _audio(container, body.audio_base64)
    note.question = body.question
    note.answer = body.answer
    note.updated_at = utcnow()
    if (audio or body.remove_audio) and note.audio_key:
        await container.storage.delete(note.audio_key)
        note.audio_key = note.audio_type = None
    if audio:
        note.audio_key = f"families/{auth.family.id}/notes/{note.id}"
        note.audio_type = audio[1]
        await container.storage.put(note.audio_key, audio[0])
    await session.commit()
    return NoteOut.of(note, await _names(session, auth.family.id))


@router.delete("/notes/{note_id}", status_code=204)
async def delete_note(note_id: str, auth: ChildDep, session: SessionDep, container: ContainerDep) -> Response:
    note = await _note(session, auth, note_id)
    if note.audio_key:
        await container.storage.delete(note.audio_key)
    await session.delete(note)
    await session.commit()
    return Response(status_code=204)


@router.get("/notes/{note_id}/audio")
async def note_audio(note_id: str, auth: AuthDep, session: SessionDep, container: ContainerDep) -> Response:
    note = await _note(session, auth, note_id)
    audio = await container.storage.get(note.audio_key) if note.audio_key else None
    if audio is None:
        raise HTTPException(status_code=404, detail="Lời dặn này không có bản thu.")
    return Response(
        audio, media_type=note.audio_type or "audio/mp4", headers={"cache-control": "private, max-age=3600"}
    )

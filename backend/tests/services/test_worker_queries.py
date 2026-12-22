"""Các vòng chạy nền quét mọi gia đình: số câu SQL không được tăng theo số nhà khi chẳng có gì mới."""

from datetime import UTC, datetime

from sqlalchemy import event

from src.services.care import CareWorker
from tests.conftest import setup_family


async def _count(container, run) -> int:
    seen: list[str] = []

    def record(_conn, _cursor, statement, *_rest) -> None:
        seen.append(statement)

    engine = container.engine.sync_engine
    event.listen(engine, "before_cursor_execute", record)
    try:
        await run()
    finally:
        event.remove(engine, "before_cursor_execute", record)
    return len(seen)


async def test_quiet_care_sweep_does_not_grow_with_families(client, family, container):
    worker = CareWorker(container.sessionmaker)
    # 13:00 giờ Việt Nam: đã quá giờ hỏi thăm, chưa tới giờ bản tin.
    now = datetime(2026, 12, 22, 6, 0, tzinfo=UTC)

    async def sweep() -> None:
        await worker.run_once(now=now)

    await sweep()
    few = await _count(container, sweep)
    for index in range(5):
        await setup_family(client, child_name=f"N{index}")
    await sweep()
    assert await _count(container, sweep) == few

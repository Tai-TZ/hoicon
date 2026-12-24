"""Migration của Alembic phải tạo đúng cấu trúc như src/db/models.py (quên tạo migration thì test này đỏ)."""

import asyncio
import sqlite3

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext

from src.core.config import BACKEND_DIR
from src.db import models  # noqa: F401 - nạp các bảng vào Base.metadata
from src.db.base import Base
from src.db.session import create_engine


def _config(url: str) -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.attributes["url"] = url
    config.attributes["skip_logging"] = True
    return config


async def _diff(url: str) -> list:
    engine = create_engine(url)
    async with engine.connect() as connection:
        diff = await connection.run_sync(
            lambda sync: compare_metadata(MigrationContext.configure(sync, opts={"compare_type": True}), Base.metadata)
        )
    await engine.dispose()
    return diff


def test_migrations_match_models(tmp_path):
    url = f"sqlite+aiosqlite:///{tmp_path / 'migrated.db'}"
    command.upgrade(_config(url), "head")
    assert asyncio.run(_diff(url)) == []
    command.downgrade(_config(url), "base")


def test_existing_parents_get_the_title_in_their_name(tmp_path):
    path = tmp_path / "old.db"
    config = _config(f"sqlite+aiosqlite:///{path}")
    command.upgrade(config, "0012")
    with sqlite3.connect(path) as db:
        db.execute("INSERT INTO families (id, parent_title, child_title, created_at) VALUES ('f', 'mẹ', 'con', 0)")
        people = [("lan", "parent", "Lan"), ("me", "parent", "Mẹ"), ("bo", "parent", "Bố"), ("tu", "parent", "Ông Tư")]
        for person in [*people, ("con", "child", "Bà Con")]:
            db.execute(
                "INSERT INTO members (id, family_id, role, display_name, created_at) VALUES (?, 'f', ?, ?, 0)", person
            )
        db.execute(
            "INSERT INTO devices (id, member_id, token_hash, platform, created_at) VALUES ('d', 'bo', 'h', 'ios', 0)"
        )
    command.upgrade(config, "head")
    with sqlite3.connect(path) as db:
        titles = dict(db.execute("SELECT id, title FROM members"))
        assert db.execute("SELECT member_id FROM devices").fetchall() == [("bo",)]  # máy đã ghép còn nguyên
    assert titles == {"lan": None, "me": None, "bo": "bố", "tu": "ông", "con": None}


def test_existing_prescriptions_get_an_owner_without_guessing(tmp_path):
    path = tmp_path / "old.db"
    config = _config(f"sqlite+aiosqlite:///{path}")
    command.upgrade(config, "0013")
    with sqlite3.connect(path) as db:
        for family_id, people in {"one": ["lan"], "two": ["me", "bo"]}.items():
            db.execute(
                "INSERT INTO families (id, parent_title, child_title, created_at) VALUES (?, 'mẹ', 'con', 0)",
                (family_id,),
            )
            for person in people:
                db.execute(
                    "INSERT INTO members (id, family_id, role, display_name, created_at) VALUES (?, ?, 'parent', ?, 0)",
                    (person, family_id, person),
                )
        _insert(db, "events", id="photo", family_id="two", asked_by="bo", risk="green", kind="prescription")
        for id_, family_id, event_id in (("p1", "one", None), ("p2", "two", "photo"), ("p3", "two", None)):
            _insert(
                db, "prescriptions", id=id_, family_id=family_id, event_id=event_id, status="confirmed", source="manual"
            )
            _insert(db, "prescription_items", id=f"i-{id_}", prescription_id=id_)
        for id_, family_id in (("d1", "one"), ("d2", "two")):
            _insert(db, "dose_logs", id=id_, family_id=family_id, status="missed")
    command.upgrade(config, "head")
    with sqlite3.connect(path) as db:
        assert dict(db.execute("SELECT id, member_id FROM prescriptions")) == {"p1": "lan", "p2": "bo", "p3": None}
        assert dict(db.execute("SELECT id, member_id FROM dose_logs")) == {"d1": "lan", "d2": None}
        assert db.execute("SELECT count(*) FROM prescription_items").fetchone() == (3,)
    command.downgrade(config, "0013")


def _insert(db: sqlite3.Connection, table: str, **values) -> None:
    """Thêm một dòng, cột bắt buộc nào không nói tới thì điền 0."""
    for _, name, _, required, default, _ in db.execute(f"PRAGMA table_info({table})").fetchall():
        if required and default is None:
            values.setdefault(name, 0)
    names = ", ".join(values)
    db.execute(f"INSERT INTO {table} ({names}) VALUES ({', '.join('?' * len(values))})", tuple(values.values()))

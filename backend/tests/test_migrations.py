"""Migration của Alembic phải tạo đúng cấu trúc như src/db/models.py (quên tạo migration thì test này đỏ)."""

import asyncio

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

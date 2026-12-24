import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.engine import Connection, make_url

from src.core.config import get_settings
from src.db import models  # noqa: F401 - nạp các bảng vào Base.metadata
from src.db.base import Base, UTCDateTime
from src.db.session import create_engine

config = context.config
if config.config_file_name and not config.attributes.get("skip_logging"):
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def database_url() -> str:
    # Test truyền địa chỉ riêng qua config; bình thường lấy DATABASE_URL trong cấu hình.
    return config.attributes.get("url") or get_settings().database_url_resolved


def render_item(type_: str, obj, _context):
    # Ghi kiểu chuẩn vào file migration để file không phụ thuộc vào code của app.
    if type_ == "type" and isinstance(obj, UTCDateTime):
        return "sa.DateTime(timezone=True)"
    return False


def configure(connection: Connection | None = None, url: str | None = None) -> None:
    is_sqlite = make_url(url or database_url()).get_backend_name() == "sqlite"
    context.configure(
        connection=connection,
        url=url,
        target_metadata=target_metadata,
        render_item=render_item,
        # SQLite không ALTER được nhiều thứ; chế độ batch tạo bảng mới rồi chép dữ liệu sang.
        render_as_batch=is_sqlite,
        compare_type=True,
        literal_binds=connection is None,
    )


def run_migrations_offline() -> None:
    configure(url=database_url())
    with context.begin_transaction():
        context.run_migrations()


def _run_sync(connection: Connection) -> None:
    if connection.dialect.name == "sqlite":
        # Batch xoá bảng cũ rồi thay bằng bảng mới: khoá ngoại đang bật thì ON DELETE CASCADE xoá luôn dữ liệu ở bảng
        # con (sửa bảng members là mất mọi máy đã ghép). Phải tắt trước khi mở giao dịch thì mới có tác dụng.
        connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
        connection.commit()
    configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    engine = create_engine(database_url())
    async with engine.connect() as connection:
        await connection.run_sync(_run_sync)
    await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())

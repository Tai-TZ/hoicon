"""note hints

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-02 15:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Cột rỗng được, không giá trị mặc định: thêm vào bảng lớn không phải viết lại bảng.
    with op.batch_alter_table("events") as batch:
        batch.add_column(sa.Column("note_hint_closed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("events") as batch:
        batch.drop_column("note_hint_closed_at")

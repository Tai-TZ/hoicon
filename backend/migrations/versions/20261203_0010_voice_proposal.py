"""voice proposal waiting for parents

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-03 15:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("families", sa.Column("voice_proposal", sa.JSON(), nullable=True))
    op.add_column("voice_profiles", sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True))
    # Giọng đã dùng trước khi có bước hỏi bố mẹ: coi như đã đồng ý, để máy bố mẹ không đổi giọng đột ngột.
    op.execute("UPDATE voice_profiles SET approved_at = updated_at WHERE status = 'ready'")


def downgrade() -> None:
    op.drop_column("voice_profiles", "approved_at")
    op.drop_column("families", "voice_proposal")

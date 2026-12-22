"""home blood pressure log

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-22 21:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "blood_pressures",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("family_id", sa.String(length=32), nullable=False),
        sa.Column("member_id", sa.String(length=32), nullable=False),
        sa.Column("client_request_id", sa.String(length=64), nullable=False),
        sa.Column("reading_enc", sa.Text(), nullable=False),
        sa.Column("measured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["family_id"], ["families.id"], name=op.f("fk_blood_pressures_family_id_families"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["member_id"], ["members.id"], name=op.f("fk_blood_pressures_member_id_members"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_blood_pressures")),
        sa.UniqueConstraint("member_id", "client_request_id", name=op.f("uq_blood_pressures_member_id")),
    )
    op.create_index("ix_blood_pressures_family_measured", "blood_pressures", ["family_id", "measured_at"])


def downgrade() -> None:
    op.drop_index("ix_blood_pressures_family_measured", table_name="blood_pressures")
    op.drop_table("blood_pressures")

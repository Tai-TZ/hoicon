"""own title for each parent

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-24 16:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TITLES = ("mẹ", "bố", "ông", "bà")


def upgrade() -> None:
    with op.batch_alter_table("members") as batch:
        batch.add_column(sa.Column("title", sa.String(length=8), nullable=True))
        batch.create_check_constraint(op.f("ck_members_title"), "title IN ('mẹ', 'bố', 'ông', 'bà')")
    # Trước đây nhà có cả bố và mẹ chỉ phân biệt được bằng tên ("Bố", "Ông Tư"): lấy luôn cách gọi trong tên.
    columns = ("id", "family_id", "role", "display_name", "title")
    members = sa.table("members", *(sa.column(name) for name in columns))
    families = sa.table("families", sa.column("id"), sa.column("parent_title"))
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(members.c.id, members.c.display_name, families.c.parent_title)
        .join_from(members, families, members.c.family_id == families.c.id)
        .where(members.c.role == "parent")
    ).all()
    for member_id, name, family_title in rows:
        first = (name.split() or [""])[0].lower()
        if first in TITLES and first != family_title:
            connection.execute(members.update().where(members.c.id == member_id).values(title=first))


def downgrade() -> None:
    with op.batch_alter_table("members") as batch:
        batch.drop_constraint(op.f("ck_members_title"), type_="check")
        batch.drop_column("title")

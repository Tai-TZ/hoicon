"""prescriptions and doses belong to one parent

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-24 18:00:00
"""

from collections import defaultdict
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("prescriptions") as batch:
        batch.add_column(sa.Column("member_id", sa.String(length=32), nullable=True))
        batch.create_foreign_key(
            op.f("fk_prescriptions_member_id_members"), "members", ["member_id"], ["id"], ondelete="CASCADE"
        )
    with op.batch_alter_table("dose_logs") as batch:
        batch.drop_constraint(op.f("uq_dose_logs_family_id"), type_="unique")
        batch.create_unique_constraint(op.f("uq_dose_logs_member_id"), ["member_id", "day", "time"])
        batch.create_index(op.f("ix_dose_logs_family_id"), ["family_id"])

    members = sa.table("members", sa.column("id"), sa.column("family_id"), sa.column("role"))
    events = sa.table("events", sa.column("id"), sa.column("asked_by"))
    prescriptions = sa.table(
        "prescriptions", sa.column("id"), sa.column("family_id"), sa.column("event_id"), sa.column("member_id")
    )
    doses = sa.table("dose_logs", sa.column("family_id"), sa.column("member_id"))
    connection = op.get_bind()
    parents: dict[str, list[str]] = defaultdict(list)
    for member_id, family_id in connection.execute(
        sa.select(members.c.id, members.c.family_id).where(members.c.role == "parent")
    ):
        parents[family_id].append(member_id)
    # Nhà một người bố mẹ: mọi đơn và giờ uống cũ là của người đó.
    for family_id, ids in parents.items():
        if len(ids) == 1:
            for table in (prescriptions, doses):
                connection.execute(
                    table.update()
                    .where(table.c.family_id == family_id, table.c.member_id.is_(None))
                    .values(member_id=ids[0])
                )
    # Nhà nhiều người: của người đã chụp đơn. Không rõ thì để trống cho người con chọn, không đoán.
    asked = connection.execute(
        sa.select(prescriptions.c.id, prescriptions.c.family_id, events.c.asked_by)
        .join_from(prescriptions, events, prescriptions.c.event_id == events.c.id)
        .where(prescriptions.c.member_id.is_(None))
    ).all()
    for prescription_id, family_id, asker in asked:
        if asker in parents[family_id]:
            connection.execute(
                prescriptions.update().where(prescriptions.c.id == prescription_id).values(member_id=asker)
            )


def downgrade() -> None:
    # Bản cũ chỉ giữ được một dòng cho mỗi giờ uống của cả nhà.
    doses = sa.table("dose_logs", *(sa.column(name) for name in ("id", "family_id", "day", "time")))
    kept = sa.select(sa.func.min(doses.c.id)).group_by(doses.c.family_id, doses.c.day, doses.c.time)
    op.get_bind().execute(doses.delete().where(doses.c.id.not_in(kept)))
    with op.batch_alter_table("dose_logs") as batch:
        batch.drop_index(op.f("ix_dose_logs_family_id"))
        batch.drop_constraint(op.f("uq_dose_logs_member_id"), type_="unique")
        batch.create_unique_constraint(op.f("uq_dose_logs_family_id"), ["family_id", "day", "time"])
    with op.batch_alter_table("prescriptions") as batch:
        batch.drop_constraint(op.f("fk_prescriptions_member_id_members"), type_="foreignkey")
        batch.drop_column("member_id")

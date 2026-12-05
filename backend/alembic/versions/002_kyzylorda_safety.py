"""Kyzylorda city safety map schema extension

Revision ID: 002_kyzylorda_safety
Revises: 001_initial
Create Date: 2026-12-05
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from app.core.database import Base
import app.models  # noqa: F401

revision: str = "002_kyzylorda_safety"
down_revision: Union[str, None] = "001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    Base.metadata.create_all(bind=bind)

    # Ensure report_status_history has safety_report_id column when upgrading existing DB
    if "report_status_history" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("report_status_history")}
        if "safety_report_id" not in cols:
            op.add_column("report_status_history", sa.Column("safety_report_id", sa.Integer(), nullable=True))


def downgrade() -> None:
    for tbl in ["report_verifications", "lighting_reports", "safety_reports", "incident_categories", "geographical_layers", "city_areas"]:
        op.drop_table(tbl)

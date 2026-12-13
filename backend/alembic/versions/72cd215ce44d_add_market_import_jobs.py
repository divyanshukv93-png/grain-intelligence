"""Add market import jobs."""

from alembic import op
import sqlalchemy as sa

revision = "72cd215ce44d"
down_revision = "0002_market_price_dimensions"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not inspector.has_table("market_import_jobs"):
        op.create_table(
            "market_import_jobs",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("commodity", sa.String(60), nullable=False),
            sa.Column("state", sa.String(60), nullable=False),
            sa.Column("district", sa.String(80), nullable=False),
            sa.Column("next_offset", sa.Integer(), nullable=False),
            sa.Column("page_size", sa.Integer(), nullable=False),
            sa.Column("target_records", sa.Integer(), nullable=False),
            sa.Column("status", sa.String(20), nullable=False),
            sa.Column("pages_fetched", sa.Integer(), nullable=False),
            sa.Column("fetched", sa.Integer(), nullable=False),
            sa.Column("inserted", sa.Integer(), nullable=False),
            sa.Column("skipped", sa.Integer(), nullable=False),
            sa.Column("invalid", sa.Integer(), nullable=False),
            sa.Column("last_error", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "state", "district", "commodity",
                name="uq_market_import_job"
            ),
        )

    inspector = sa.inspect(bind)
    indexes = {i["name"] for i in inspector.get_indexes("market_import_jobs")}

    if "ix_market_import_jobs_status" not in indexes:
        op.create_index(
            "ix_market_import_jobs_status",
            "market_import_jobs",
            ["status"],
            unique=False,
        )


def downgrade():
    # Preserve the table because the initial migration may have
    # created it before this revision was applied.
    pass

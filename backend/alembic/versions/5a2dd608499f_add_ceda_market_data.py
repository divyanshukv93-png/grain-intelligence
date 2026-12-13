"""Add CEDA market data tables safely."""

from alembic import op
import sqlalchemy as sa

revision = "5a2dd608499f"
down_revision = "72cd215ce44d"
branch_labels = None
depends_on = None


def _table_exists(name):
    return sa.inspect(op.get_bind()).has_table(name)


def _index_exists(table, index):
    inspector = sa.inspect(op.get_bind())
    return any(
        item["name"] == index
        for item in inspector.get_indexes(table)
    )


def _create_index_if_missing(name, table, columns, unique=False):
    if not _index_exists(table, name):
        op.create_index(name, table, columns, unique=unique)


def upgrade():
    if not _table_exists("ceda_commodities"):
        op.create_table(
            "ceda_commodities",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("commodity_id", sa.Integer(), nullable=False),
            sa.Column("commodity_name", sa.String(120), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )

    _create_index_if_missing(
        "ix_ceda_commodities_commodity_id",
        "ceda_commodities", ["commodity_id"], unique=True
    )
    _create_index_if_missing(
        "ix_ceda_commodities_commodity_name",
        "ceda_commodities", ["commodity_name"]
    )
    _create_index_if_missing(
        "ix_ceda_commodities_id",
        "ceda_commodities", ["id"]
    )

    if not _table_exists("ceda_geographies"):
        op.create_table(
            "ceda_geographies",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("state_id", sa.Integer(), nullable=False),
            sa.Column("state_name", sa.String(100), nullable=False),
            sa.Column("district_id", sa.Integer(), nullable=False),
            sa.Column("district_name", sa.String(120), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )

    _create_index_if_missing(
        "ix_ceda_geographies_district_id",
        "ceda_geographies", ["district_id"], unique=True
    )
    _create_index_if_missing(
        "ix_ceda_geographies_district_name",
        "ceda_geographies", ["district_name"]
    )
    _create_index_if_missing(
        "ix_ceda_geographies_id",
        "ceda_geographies", ["id"]
    )
    _create_index_if_missing(
        "ix_ceda_geographies_state_id",
        "ceda_geographies", ["state_id"]
    )
    _create_index_if_missing(
        "ix_ceda_geographies_state_name",
        "ceda_geographies", ["state_name"]
    )

    if not _table_exists("ceda_market_prices"):
        op.create_table(
            "ceda_market_prices",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("commodity_id", sa.Integer(), nullable=False),
            sa.Column("commodity", sa.String(120), nullable=False),
            sa.Column("state_id", sa.Integer(), nullable=False),
            sa.Column("state", sa.String(100), nullable=False),
            sa.Column("district_id", sa.Integer(), nullable=True),
            sa.Column("district", sa.String(120), nullable=True),
            sa.Column("market_id", sa.Integer(), nullable=True),
            sa.Column("market", sa.String(150), nullable=True),
            sa.Column("arrival_date", sa.Date(), nullable=False),
            sa.Column("min_price", sa.Float(), nullable=True),
            sa.Column("max_price", sa.Float(), nullable=True),
            sa.Column("modal_price", sa.Float(), nullable=False),
            sa.Column("aggregation_level", sa.String(20), nullable=False),
            sa.Column("source", sa.String(80), nullable=False),
            sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "commodity_id", "state_id", "district_id",
                "market_id", "arrival_date",
                name="uq_ceda_market_price"
            ),
        )

    _create_index_if_missing(
        "ix_ceda_market_prices_aggregation_level",
        "ceda_market_prices", ["aggregation_level"]
    )
    _create_index_if_missing(
        "ix_ceda_market_prices_arrival_date",
        "ceda_market_prices", ["arrival_date"]
    )
    _create_index_if_missing(
        "ix_ceda_market_prices_commodity",
        "ceda_market_prices", ["commodity"]
    )
    _create_index_if_missing(
        "ix_ceda_market_prices_commodity_id",
        "ceda_market_prices", ["commodity_id"]
    )
    _create_index_if_missing(
        "ix_ceda_market_prices_id",
        "ceda_market_prices", ["id"]
    )
    _create_index_if_missing(
        "ix_ceda_market_prices_state_id",
        "ceda_market_prices", ["state_id"]
    )

    if not _table_exists("ceda_market_quantities"):
        op.create_table(
            "ceda_market_quantities",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("commodity_id", sa.Integer(), nullable=False),
            sa.Column("commodity", sa.String(120), nullable=False),
            sa.Column("state_id", sa.Integer(), nullable=False),
            sa.Column("state", sa.String(100), nullable=False),
            sa.Column("district_id", sa.Integer(), nullable=True),
            sa.Column("district", sa.String(120), nullable=True),
            sa.Column("market_id", sa.Integer(), nullable=True),
            sa.Column("market", sa.String(150), nullable=True),
            sa.Column("arrival_date", sa.Date(), nullable=False),
            sa.Column("quantity", sa.Float(), nullable=False),
            sa.Column("aggregation_level", sa.String(20), nullable=False),
            sa.Column("quantity_unit", sa.String(50), nullable=True),
            sa.Column("source", sa.String(80), nullable=False),
            sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "commodity_id", "state_id", "district_id",
                "market_id", "arrival_date",
                name="uq_ceda_market_quantity"
            ),
        )

    _create_index_if_missing(
        "ix_ceda_market_quantities_aggregation_level",
        "ceda_market_quantities", ["aggregation_level"]
    )
    _create_index_if_missing(
        "ix_ceda_market_quantities_arrival_date",
        "ceda_market_quantities", ["arrival_date"]
    )
    _create_index_if_missing(
        "ix_ceda_market_quantities_commodity",
        "ceda_market_quantities", ["commodity"]
    )
    _create_index_if_missing(
        "ix_ceda_market_quantities_commodity_id",
        "ceda_market_quantities", ["commodity_id"]
    )
    _create_index_if_missing(
        "ix_ceda_market_quantities_id",
        "ceda_market_quantities", ["id"]
    )
    _create_index_if_missing(
        "ix_ceda_market_quantities_state_id",
        "ceda_market_quantities", ["state_id"]
    )


def downgrade():
    # Intentionally preserve tables: the initial migration used
    # metadata.create_all(), so these tables may predate this revision.
    pass


"""Add commodity code, variety and grade to market prices."""

from alembic import op
import sqlalchemy as sa


revision = "0002_market_price_dimensions"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    existing_columns = {
        column["name"]
        for column in inspector.get_columns("market_prices")
    }

    new_columns = [
        ("commodity_code", sa.String(length=30)),
        ("variety", sa.String(length=100)),
        ("grade", sa.String(length=60)),
    ]

    for name, column_type in new_columns:
        if name not in existing_columns:
            op.add_column(
                "market_prices",
                sa.Column(
                    name,
                    column_type,
                    nullable=False,
                    server_default="",
                ),
            )

    inspector = sa.inspect(bind)

    constraints = {
        constraint["name"]: constraint["column_names"]
        for constraint in inspector.get_unique_constraints(
            "market_prices"
        )
    }

    desired = [
        "state",
        "district",
        "commodity",
        "market",
        "arrival_date",
        "variety",
        "grade",
    ]

    old = [
        "commodity",
        "market",
        "arrival_date",
    ]

    current = constraints.get("uq_price")

    if current == old:
        op.drop_constraint(
            "uq_price",
            "market_prices",
            type_="unique",
        )
        current = None

    if current is None:
        op.create_unique_constraint(
            "uq_price",
            "market_prices",
            desired,
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    constraints = {
        constraint["name"]: constraint["column_names"]
        for constraint in inspector.get_unique_constraints(
            "market_prices"
        )
    }

    current = constraints.get("uq_price")

    if current == [
        "state",
        "district",
        "commodity",
        "market",
        "arrival_date",
        "variety",
        "grade",
    ]:
        op.drop_constraint(
            "uq_price",
            "market_prices",
            type_="unique",
        )

    if not any(
        constraint["column_names"] == [
            "commodity",
            "market",
            "arrival_date",
        ]
        for constraint in inspector.get_unique_constraints(
            "market_prices"
        )
    ):
        op.create_unique_constraint(
            "uq_price",
            "market_prices",
            [
                "commodity",
                "market",
                "arrival_date",
            ],
        )

    inspector = sa.inspect(bind)

    existing_columns = {
        column["name"]
        for column in inspector.get_columns("market_prices")
    }

    for name in ("grade", "variety", "commodity_code"):
        if name in existing_columns:
            op.drop_column("market_prices", name)

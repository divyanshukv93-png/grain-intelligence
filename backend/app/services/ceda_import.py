
from datetime import date, datetime, timezone

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.models import (
    CedaCommodity,
    CedaGeography,
    CedaMarketPrice,
    CedaMarketQuantity,
)
from app.services.ceda_client import CedaClient


def sync_ceda_catalogues(db: Session) -> dict:
    client = CedaClient()

    commodities = client.commodities()
    geographies = client.geographies()

    commodity_rows = []

    for item in commodities:
        commodity_id = item.get("commodity_id")
        name = item.get("commodity_name")

        if commodity_id is None or not name:
            continue

        commodity_rows.append({
            "commodity_id": int(commodity_id),
            "commodity_name": str(name).strip(),
        })

    if commodity_rows:
        statement = insert(CedaCommodity).values(commodity_rows)
        statement = statement.on_conflict_do_update(
            index_elements=["commodity_id"],
            set_={
                "commodity_name": statement.excluded.commodity_name,
                "updated_at": datetime.now(timezone.utc),
            },
        )
        db.execute(statement)

    geography_rows = []

    for item in geographies:
        state_id = item.get("census_state_id")
        state_name = item.get("census_state_name")
        district_id = item.get("census_district_id")
        district_name = item.get("census_district_name")

        if None in (state_id, district_id) or not state_name or not district_name:
            continue

        geography_rows.append({
            "state_id": int(state_id),
            "state_name": str(state_name).strip(),
            "district_id": int(district_id),
            "district_name": str(district_name).strip(),
        })

    if geography_rows:
        statement = insert(CedaGeography).values(geography_rows)
        statement = statement.on_conflict_do_update(
            index_elements=["district_id"],
            set_={
                "state_id": statement.excluded.state_id,
                "state_name": statement.excluded.state_name,
                "district_name": statement.excluded.district_name,
                "updated_at": datetime.now(timezone.utc),
            },
        )
        db.execute(statement)

    db.commit()

    return {
        "commodities_synced": len(commodity_rows),
        "geographies_synced": len(geography_rows),
    }


def import_ceda_national_data(
    db: Session,
    commodity_id: int,
    from_date: date,
    to_date: date,
) -> dict:
    if from_date > to_date:
        raise ValueError("from_date cannot be after to_date")

    if (to_date - from_date).days > 366:
        raise ValueError("Maximum date range per request is 366 days")

    commodity = (
        db.query(CedaCommodity)
        .filter(CedaCommodity.commodity_id == commodity_id)
        .first()
    )

    if commodity is None:
        raise ValueError(
            "Commodity not found. Synchronize CEDA catalogues first."
        )

    client = CedaClient()

    prices = client.prices(
        commodity_id=commodity_id,
        from_date=from_date,
        to_date=to_date,
        state_id=0,
    )

    quantities = client.quantities(
        commodity_id=commodity_id,
        from_date=from_date,
        to_date=to_date,
        state_id=0,
    )

    price_rows = []

    for item in prices:
        raw_date = item.get("date")
        modal = item.get("modal_price")

        if not raw_date or modal is None:
            continue

        observation_date = date.fromisoformat(str(raw_date)[:10])
        modal = float(modal)

        if modal < 0:
            continue

        minimum = item.get("min_price")
        maximum = item.get("max_price")

        price_rows.append({
            "commodity_id": commodity_id,
            "commodity": commodity.commodity_name,
            "state_id": 0,
            "state": "All India",
            "district_id": 0,
            "district": "All India",
            "market_id": 0,
            "market": "All India",
            "arrival_date": observation_date,
            "min_price": float(minimum) if minimum is not None else None,
            "max_price": float(maximum) if maximum is not None else None,
            "modal_price": modal,
            "aggregation_level": "national",
            "source": "CEDA-Agmarknet",
            "fetched_at": datetime.now(timezone.utc),
        })

    quantity_rows = []

    for item in quantities:
        raw_date = item.get("date")
        quantity = item.get("quantity")

        if not raw_date or quantity is None:
            continue

        observation_date = date.fromisoformat(str(raw_date)[:10])
        quantity = float(quantity)

        if quantity < 0:
            continue

        quantity_rows.append({
            "commodity_id": commodity_id,
            "commodity": commodity.commodity_name,
            "state_id": 0,
            "state": "All India",
            "district_id": None,
            "district": None,
            "market_id": None,
            "market": None,
            "arrival_date": observation_date,
            "quantity": quantity,
            "aggregation_level": "national",
            "quantity_unit": None,
            "source": "CEDA-Agmarknet",
            "fetched_at": datetime.now(timezone.utc),
        })

    try:
        if price_rows:
            statement = insert(CedaMarketPrice).values(price_rows)
            statement = statement.on_conflict_do_update(
                constraint="uq_ceda_market_price",
                set_={
                    "min_price": statement.excluded.min_price,
                    "max_price": statement.excluded.max_price,
                    "modal_price": statement.excluded.modal_price,
                    "fetched_at": statement.excluded.fetched_at,
                },
            )
            db.execute(statement)

        if quantity_rows:
            statement = insert(CedaMarketQuantity).values(quantity_rows)
            statement = statement.on_conflict_do_update(
                constraint="uq_ceda_market_quantity",
                set_={
                    "quantity": statement.excluded.quantity,
                    "fetched_at": statement.excluded.fetched_at,
                },
            )
            db.execute(statement)

        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "commodity": commodity.commodity_name,
        "commodity_id": commodity_id,
        "from_date": from_date.isoformat(),
        "to_date": to_date.isoformat(),
        "prices_received": len(prices),
        "prices_saved": len(price_rows),
        "quantities_received": len(quantities),
        "quantities_saved": len(quantity_rows),
        "aggregation_level": "national",
        "source": "CEDA-Agmarknet",
    }

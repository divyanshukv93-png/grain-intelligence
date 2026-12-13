
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import current_user, require_roles
from app.database.session import get_db
from app.models.models import (
    CedaCommodity,
    CedaGeography,
    CedaMarketPrice,
    CedaMarketQuantity,
)
from app.services.ceda_client import CedaAPIError
from app.services.ceda_import import (
    import_ceda_national_data,
    sync_ceda_catalogues,
)

router = APIRouter(
    prefix="/api/market-data/ceda",
    tags=["ceda-market-data"],
)


@router.post("/sync")
def sync_catalogues(
    db: Session = Depends(get_db),
    user=Depends(require_roles("admin")),
):
    try:
        return {
            "status": "success",
            **sync_ceda_catalogues(db),
        }
    except CedaAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/commodities")
def get_commodities(
    db: Session = Depends(get_db),
    user=Depends(current_user),
):
    rows = (
        db.query(CedaCommodity)
        .order_by(CedaCommodity.commodity_name)
        .all()
    )

    return {
        "count": len(rows),
        "data": [
            {
                "commodity_id": row.commodity_id,
                "commodity_name": row.commodity_name,
            }
            for row in rows
        ],
    }


@router.get("/geographies")
def get_geographies(
    state_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Depends(current_user),
):
    query = db.query(CedaGeography)

    if state_id is not None:
        query = query.filter(CedaGeography.state_id == state_id)

    rows = query.order_by(
        CedaGeography.state_name,
        CedaGeography.district_name,
    ).all()

    return {
        "count": len(rows),
        "data": [
            {
                "state_id": row.state_id,
                "state_name": row.state_name,
                "district_id": row.district_id,
                "district_name": row.district_name,
            }
            for row in rows
        ],
    }


@router.post("/import/national")
def import_national(
    commodity_id: int = Query(gt=0),
    from_date: date = Query(),
    to_date: date = Query(),
    db: Session = Depends(get_db),
    user=Depends(require_roles("admin")),
):
    try:
        return {
            "status": "success",
            **import_ceda_national_data(
                db=db,
                commodity_id=commodity_id,
                from_date=from_date,
                to_date=to_date,
            ),
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except CedaAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/prices")
def get_ceda_prices(
    commodity_id: int | None = None,
    state_id: int | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = Query(default=500, ge=1, le=5000),
    db: Session = Depends(get_db),
    user=Depends(current_user),
):
    query = db.query(CedaMarketPrice)

    if commodity_id is not None:
        query = query.filter(
            CedaMarketPrice.commodity_id == commodity_id
        )

    if state_id is not None:
        query = query.filter(CedaMarketPrice.state_id == state_id)

    if from_date is not None:
        query = query.filter(CedaMarketPrice.arrival_date >= from_date)

    if to_date is not None:
        query = query.filter(CedaMarketPrice.arrival_date <= to_date)

    rows = (
        query.order_by(CedaMarketPrice.arrival_date.desc())
        .limit(limit)
        .all()
    )

    return {
        "count": len(rows),
        "unit": "Rs/quintal",
        "source": "CEDA-Agmarknet",
        "data_type": "historical",
        "data": [
            {
                "commodity_id": row.commodity_id,
                "commodity": row.commodity,
                "state_id": row.state_id,
                "state": row.state,
                "district_id": row.district_id,
                "district": row.district,
                "market_id": row.market_id,
                "market": row.market,
                "date": row.arrival_date.isoformat(),
                "min_price": row.min_price,
                "max_price": row.max_price,
                "modal_price": row.modal_price,
                "aggregation_level": row.aggregation_level,
            }
            for row in rows
        ],
    }


@router.get("/quantities")
def get_ceda_quantities(
    commodity_id: int | None = None,
    state_id: int | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = Query(default=500, ge=1, le=5000),
    db: Session = Depends(get_db),
    user=Depends(current_user),
):
    query = db.query(CedaMarketQuantity)

    if commodity_id is not None:
        query = query.filter(
            CedaMarketQuantity.commodity_id == commodity_id
        )

    if state_id is not None:
        query = query.filter(CedaMarketQuantity.state_id == state_id)

    if from_date is not None:
        query = query.filter(
            CedaMarketQuantity.arrival_date >= from_date
        )

    if to_date is not None:
        query = query.filter(
            CedaMarketQuantity.arrival_date <= to_date
        )

    rows = (
        query.order_by(CedaMarketQuantity.arrival_date.desc())
        .limit(limit)
        .all()
    )

    return {
        "count": len(rows),
        "source": "CEDA-Agmarknet",
        "data_type": "historical",
        "quantity_unit": None,
        "unit_note": "CEDA quantity unit has not yet been verified.",
        "data": [
            {
                "commodity_id": row.commodity_id,
                "commodity": row.commodity,
                "state_id": row.state_id,
                "state": row.state,
                "district_id": row.district_id,
                "district": row.district,
                "market_id": row.market_id,
                "market": row.market,
                "date": row.arrival_date.isoformat(),
                "quantity": row.quantity,
                "aggregation_level": row.aggregation_level,
            }
            for row in rows
        ],
    }

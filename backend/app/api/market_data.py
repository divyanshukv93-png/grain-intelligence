
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user, require_roles
from app.database.session import get_db
from app.models.models import MarketPrice, MarketImportJob, User
from app.services.market_import import (
    MarketImportError,
    import_prices,
    import_prices_bulk,
    create_or_get_import_job,
    run_import_job,
    get_import_job,
    list_import_jobs,
)


router = APIRouter(
    prefix="/api/market-data",
    tags=["market-data"],
)


def _job_response(job):
    return {
        "id": job.id,
        "commodity": job.commodity,
        "state": job.state,
        "district": job.district,
        "status": job.status,
        "next_offset": job.next_offset,
        "target_records": job.target_records,
        "page_size": job.page_size,
        "pages_fetched": job.pages_fetched,
        "fetched": job.fetched,
        "inserted": job.inserted,
        "skipped": job.skipped,
        "invalid": job.invalid,
        "last_error": job.last_error,
        "created_at": job.created_at,
        "updated_at": job.updated_at,
        "completed_at": job.completed_at,
    }


@router.get("/prices")
def prices(
    commodity: str | None = None,
    state: str | None = None,
    district: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(current_user),
):
    query = (
        select(MarketPrice)
        .order_by(MarketPrice.arrival_date.desc())
        .limit(limit)
    )

    if commodity:
        query = query.where(
            MarketPrice.commodity.ilike(f"%{commodity}%")
        )

    if state:
        query = query.where(
            MarketPrice.state.ilike(f"%{state}%")
        )

    if district:
        query = query.where(
            MarketPrice.district.ilike(f"%{district}%")
        )

    results = db.scalars(query).all()

    return [
        {
            "id": price.id,
            "commodity": price.commodity,
            "commodity_code": price.commodity_code,
            "state": price.state,
            "district": price.district,
            "market": price.market,
            "variety": price.variety,
            "grade": price.grade,
            "modal_price": price.modal_price,
            "min_price": price.min_price,
            "max_price": price.max_price,
            "unit": "Rs/quintal",
            "arrival_date": price.arrival_date,
            "source": price.source,
            "fetched_at": price.fetched_at,
            "data_type": "historical",
        }
        for price in results
    ]


@router.post("/import")
def run_import(
    commodity: str = Query(min_length=2, max_length=60),
    state: str = Query(default="Delhi", min_length=2, max_length=60),
    district: str = Query(default="New Delhi", min_length=2, max_length=80),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    try:
        imported = import_prices(
            db=db,
            commodity=commodity,
            state=state,
            district=district,
            limit=limit,
        )

        return {
            "success": True,
            "imported": imported,
            "commodity": commodity,
            "state": state,
            "district": district,
            "requested_limit": limit,
        }

    except MarketImportError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/bulk-import")
def run_bulk_import(
    commodity: str = Query(min_length=2, max_length=60),
    state: str = Query(min_length=2, max_length=60),
    district: str = Query(min_length=2, max_length=80),
    max_records: int = Query(default=1000, ge=1, le=10000),
    page_size: int = Query(default=500, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    try:
        return import_prices_bulk(
            db=db,
            commodity=commodity,
            state=state,
            district=district,
            max_records=max_records,
            page_size=page_size,
        )

    except MarketImportError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/jobs/start")
def start_import_job(
    commodity: str = Query(min_length=2, max_length=60),
    state: str = Query(min_length=2, max_length=60),
    district: str = Query(min_length=2, max_length=80),
    target_records: int = Query(default=1000, ge=1, le=10000),
    page_size: int = Query(default=100, ge=1, le=500),
    max_pages: int = Query(default=4, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    try:
        job = create_or_get_import_job(
            db=db,
            commodity=commodity,
            state=state,
            district=district,
            target_records=target_records,
            page_size=page_size,
        )

        job = run_import_job(
            db=db,
            job_id=job.id,
            max_pages=max_pages,
        )

        return _job_response(job)

    except MarketImportError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/jobs/{job_id}/resume")
def resume_import_job(
    job_id: int,
    max_pages: int = Query(default=4, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    try:
        job = run_import_job(
            db=db,
            job_id=job_id,
            max_pages=max_pages,
        )
        return _job_response(job)

    except MarketImportError as exc:
        status_code = 404 if "not found" in str(exc).lower() else 409
        raise HTTPException(
            status_code=status_code,
            detail=str(exc),
        ) from exc


@router.get("/jobs")
def import_jobs(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    jobs = list_import_jobs(db, limit=limit)
    return [_job_response(job) for job in jobs]


@router.get("/jobs/{job_id}")
def import_job_status(
    job_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    job = get_import_job(db, job_id)

    if job is None:
        raise HTTPException(status_code=404, detail="Import job not found.")

    return _job_response(job)

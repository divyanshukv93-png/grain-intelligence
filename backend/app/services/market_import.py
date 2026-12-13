
from datetime import datetime, timezone
import json
import shutil
import subprocess
from urllib.parse import urlencode

from sqlalchemy import select, tuple_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import MarketPrice, MarketImportJob


class MarketImportError(Exception):
    pass


def _now():
    return datetime.now(timezone.utc)


def _num(value):
    if value is None:
        return None
    try:
        result = float(str(value).replace(",", "").strip())
        return result if result >= 0 else None
    except (TypeError, ValueError):
        return None


def _text(value, maximum):
    if value is None:
        return ""
    return str(value).strip()[:maximum]


def _parse_date(value):
    if not value:
        return None

    for fmt in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(str(value).strip(), fmt).date()
        except ValueError:
            continue

    return None


def _fetch_records(url, params):
    curl = shutil.which("curl.exe") or shutil.which("curl")

    if not curl:
        raise MarketImportError(
            "curl.exe was not found. Check Windows curl installation."
        )

    request_url = f"{url}?{urlencode(params)}"
    escaped_url = request_url.replace("\\", "\\\\").replace('"', '\\"')

    config = (
        f'url = "{escaped_url}"\n'
        "silent\n"
        "show-error\n"
        "location\n"
        "max-time = 90\n"
        'write-out = "\\n__HTTP_STATUS__:%{http_code}"\n'
    )

    try:
        result = subprocess.run(
            [curl, "--config", "-"],
            input=config,
            capture_output=True,
            text=True,
            timeout=100,
            check=False,
        )
    except subprocess.TimeoutExpired:
        raise MarketImportError(
            "data.gov.in request timed out after 100 seconds."
        ) from None
    except OSError:
        raise MarketImportError(
            "Could not start Windows curl."
        ) from None

    marker = "\n__HTTP_STATUS__:"
    if marker not in result.stdout:
        raise MarketImportError(
            "No HTTP status received from data.gov.in. "
            "Check network connectivity."
        )

    body, status_text = result.stdout.rsplit(marker, 1)

    try:
        status = int(status_text.strip())
    except ValueError:
        raise MarketImportError(
            "Could not interpret the data.gov.in response."
        ) from None

    if status != 200:
        raise MarketImportError(
            f"data.gov.in returned HTTP {status}."
        )

    if result.returncode != 0:
        raise MarketImportError(
            "curl could not complete the data.gov.in request."
        )

    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        raise MarketImportError(
            "data.gov.in returned invalid JSON."
        ) from None

    if not isinstance(payload, dict) or payload.get("status") != "ok":
        raise MarketImportError(
            "data.gov.in did not return a successful dataset response."
        )

    records = payload.get("records", [])

    if not isinstance(records, list):
        raise MarketImportError(
            "Unexpected records format from data.gov.in."
        )

    return records


def _record_to_item(record):
    day = _parse_date(record.get("Arrival_Date"))
    modal = _num(record.get("Modal_Price"))

    if day is None or modal is None or modal <= 0:
        return None

    minimum = _num(record.get("Min_Price"))
    maximum = _num(record.get("Max_Price"))

    if minimum is not None and minimum <= 0:
        return None

    if maximum is not None and maximum <= 0:
        return None

    if minimum is not None and minimum > modal:
        return None

    if maximum is not None and maximum < modal:
        return None

    if (
        minimum is not None
        and maximum is not None
        and minimum > maximum
    ):
        return None

    item = {
        "state": _text(record.get("State"), 60),
        "district": _text(record.get("District"), 80),
        "commodity": _text(record.get("Commodity"), 60),
        "market": _text(record.get("Market"), 100),
        "arrival_date": day,
        "variety": _text(record.get("Variety"), 100),
        "grade": _text(record.get("Grade"), 60),
        "commodity_code": _text(record.get("Commodity_Code"), 30),
        "min_price": minimum,
        "max_price": maximum,
        "modal_price": modal,
        "source": "data.gov.in (AGMARKNET)",
    }

    if not all(
        item[field]
        for field in ("state", "district", "commodity", "market")
    ):
        return None

    return item


def _record_key(item):
    return (
        item["state"],
        item["district"],
        item["commodity"],
        item["market"],
        item["arrival_date"],
        item["variety"],
        item["grade"],
    )


def _existing_keys(db, keys):
    if not keys:
        return set()

    rows = db.execute(
        select(
            MarketPrice.state,
            MarketPrice.district,
            MarketPrice.commodity,
            MarketPrice.market,
            MarketPrice.arrival_date,
            MarketPrice.variety,
            MarketPrice.grade,
        ).where(
            tuple_(
                MarketPrice.state,
                MarketPrice.district,
                MarketPrice.commodity,
                MarketPrice.market,
                MarketPrice.arrival_date,
                MarketPrice.variety,
                MarketPrice.grade,
            ).in_(keys)
        )
    ).all()

    return set(rows)


def _validate_configuration():
    if not settings.data_gov_api_key or not settings.market_resource_id:
        raise MarketImportError(
            "DATA_GOV_API_KEY and MARKET_RESOURCE_ID are not configured."
        )


def _validate_filters(commodity, state, district):
    commodity = _text(commodity, 60)
    state = _text(state, 60)
    district = _text(district, 80)

    if min(len(commodity), len(state), len(district)) < 2:
        raise MarketImportError(
            "Commodity, state and district must contain at least 2 characters."
        )

    return commodity, state, district


def _dataset_url():
    return (
        "https://api.data.gov.in/resource/"
        f"{settings.market_resource_id}"
    )


def _page_params(commodity, state, district, limit, offset):
    return {
        "api-key": settings.data_gov_api_key,
        "format": "json",
        "limit": limit,
        "offset": offset,
        "filters[State]": state,
        "filters[District]": district,
        "filters[Commodity]": commodity,
    }


def import_prices_bulk(
    db: Session,
    commodity: str,
    state: str,
    district: str,
    max_records: int = 1000,
    page_size: int = 500,
):
    """Backward-compatible non-persistent bulk import."""

    _validate_configuration()

    if not 1 <= page_size <= 500:
        raise MarketImportError("Page size must be between 1 and 500.")

    if not 1 <= max_records <= 10000:
        raise MarketImportError("Maximum records must be between 1 and 10000.")

    commodity, state, district = _validate_filters(
        commodity, state, district
    )

    stats = {
        "success": True,
        "commodity": commodity,
        "state": state,
        "district": district,
        "requested_records": max_records,
        "page_size": page_size,
        "pages_fetched": 0,
        "fetched": 0,
        "inserted": 0,
        "skipped": 0,
        "invalid": 0,
        "next_offset": 0,
        "complete": False,
    }

    offset = 0

    while offset < max_records:
        limit = min(page_size, max_records - offset)
        records = _fetch_records(
            _dataset_url(),
            _page_params(commodity, state, district, limit, offset),
        )

        stats["pages_fetched"] += 1
        stats["fetched"] += len(records)

        if not records:
            stats["complete"] = True
            break

        page_items = {}

        for record in records:
            item = _record_to_item(record)

            if item is None:
                stats["invalid"] += 1
                continue

            key = _record_key(item)

            if key in page_items:
                stats["skipped"] += 1
            else:
                page_items[key] = item

        existing = _existing_keys(db, list(page_items))

        new_items = []
        for key, item in page_items.items():
            if key in existing:
                stats["skipped"] += 1
            else:
                new_items.append(MarketPrice(**item))

        try:
            if new_items:
                db.add_all(new_items)
            db.commit()
        except Exception:
            db.rollback()
            raise

        stats["inserted"] += len(new_items)
        offset += len(records)
        stats["next_offset"] = offset

        if len(records) < limit:
            stats["complete"] = True
            break

    if offset >= max_records:
        stats["complete"] = True

    return stats


def import_prices(
    db: Session,
    commodity: str,
    limit: int = 100,
    state: str = "Delhi",
    district: str = "New Delhi",
) -> int:
    result = import_prices_bulk(
        db=db,
        commodity=commodity,
        state=state,
        district=district,
        max_records=limit,
        page_size=min(limit, 500),
    )
    return result["inserted"]


def create_or_get_import_job(
    db: Session,
    commodity: str,
    state: str,
    district: str,
    target_records: int = 10000,
    page_size: int = 500,
):
    _validate_configuration()

    if not 1 <= target_records <= 10000:
        raise MarketImportError(
            "Target records must be between 1 and 10000."
        )

    if not 1 <= page_size <= 500:
        raise MarketImportError("Page size must be between 1 and 500.")

    commodity, state, district = _validate_filters(
        commodity, state, district
    )

    job = db.scalar(
        select(MarketImportJob).where(
            MarketImportJob.commodity == commodity,
            MarketImportJob.state == state,
            MarketImportJob.district == district,
        )
    )

    if job is None:
        job = MarketImportJob(
            commodity=commodity,
            state=state,
            district=district,
            target_records=target_records,
            page_size=page_size,
            status="pending",
        )
        db.add(job)
    else:
        if job.status == "running":
            raise MarketImportError(
                "This import job is already marked as running."
            )

        if job.status == "completed":
            return job

        job.target_records = target_records
        job.page_size = page_size
        job.status = "pending"
        job.last_error = ""

    db.commit()
    db.refresh(job)
    return job


def run_import_job(
    db: Session,
    job_id: int,
    max_pages: int = 4,
):
    if not 1 <= max_pages <= 100:
        raise MarketImportError("max_pages must be between 1 and 100.")

    job = db.scalar(
        select(MarketImportJob)
        .where(MarketImportJob.id == job_id)
        .with_for_update()
    )

    if job is None:
        raise MarketImportError("Import job was not found.")

    if job.status == "completed":
        return job

    if job.status == "running":
        raise MarketImportError(
            "This import job is already running."
        )

    job.status = "running"
    job.last_error = ""
    db.commit()
    db.refresh(job)

    try:
        for _ in range(max_pages):
            if job.next_offset >= job.target_records:
                job.status = "completed"
                job.completed_at = _now()
                db.commit()
                break

            limit = min(
                job.page_size,
                job.target_records - job.next_offset,
            )
            offset = job.next_offset

            records = _fetch_records(
                _dataset_url(),
                _page_params(
                    job.commodity,
                    job.state,
                    job.district,
                    limit,
                    offset,
                ),
            )

            if not records:
                job.status = "completed"
                job.completed_at = _now()
                db.commit()
                break

            page_items = {}

            for record in records:
                item = _record_to_item(record)

                if item is None:
                    job.invalid += 1
                    continue

                key = _record_key(item)

                if key in page_items:
                    job.skipped += 1
                else:
                    page_items[key] = item

            existing = _existing_keys(db, list(page_items))

            new_items = []
            for key, item in page_items.items():
                if key in existing:
                    job.skipped += 1
                else:
                    new_items.append(MarketPrice(**item))

            # Market records and job progress commit together.
            # A failed commit cannot advance the stored offset.
            db.add_all(new_items)

            job.pages_fetched += 1
            job.fetched += len(records)
            job.inserted += len(new_items)
            job.next_offset += len(records)
            job.updated_at = _now()

            if len(records) < limit:
                job.status = "completed"
                job.completed_at = _now()
            elif job.next_offset >= job.target_records:
                job.status = "completed"
                job.completed_at = _now()
            else:
                job.status = "pending"

            db.commit()
            db.refresh(job)

            if job.status == "completed":
                break

        return job

    except Exception as exc:
        db.rollback()

        failed_job = db.get(MarketImportJob, job_id)
        if failed_job is not None:
            failed_job.status = "failed"
            failed_job.last_error = str(exc)[:2000]
            failed_job.updated_at = _now()
            db.commit()

        if isinstance(exc, MarketImportError):
            raise

        raise MarketImportError(
            f"Import job failed: {str(exc)[:500]}"
        ) from exc


def get_import_job(db: Session, job_id: int):
    return db.get(MarketImportJob, job_id)


def list_import_jobs(db: Session, limit: int = 100):
    return db.scalars(
        select(MarketImportJob)
        .order_by(MarketImportJob.updated_at.desc())
        .limit(limit)
    ).all()

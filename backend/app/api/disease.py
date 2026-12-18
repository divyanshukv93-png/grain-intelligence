from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.database.session import get_db
from app.ml.disease_detection.pipeline import analyze
from app.models.models import DiseaseReport, User

router = APIRouter(
    prefix="/api/disease-detection",
    tags=["disease-detection"],
)

MAX = 8 * 1024 * 1024

who = require_roles("farmer", "seller", "admin")


@router.post("/analyze")
async def run(
    file: UploadFile = File(...),
    grain_type: Literal["Wheat", "Rice", "Maize"] = Form("Wheat"),
    image_subject: Literal["plant_leaf", "harvested_grain"] = Form(
        "plant_leaf"
    ),
    db: Session = Depends(get_db),
    user: User = Depends(who),
):
    if file.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(
            status_code=415,
            detail="Only JPEG or PNG images are accepted.",
        )

    data = await file.read(MAX + 1)

    if len(data) > MAX:
        raise HTTPException(
            status_code=413,
            detail="Image larger than 8 MB.",
        )

    if not data:
        raise HTTPException(
            status_code=422,
            detail="Uploaded image is empty.",
        )

    if image_subject == "harvested_grain":
        message = (
            "Harvested-grain inspection is not available yet. "
            "The currently connected CyberLeaf model only supports "
            "plant-leaf images. No diagnosis was produced."
        )

        report = DiseaseReport(
            user_id=user.id,
            grain_type=grain_type,
            mode="unsupported",
            predicted_class=None,
            confidence=None,
            notes=message,
        )

        db.add(report)
        db.commit()
        db.refresh(report)

        return {
            "report_id": report.id,
            "grain_type": grain_type,
            "image_subject": image_subject,
            "mode": "unsupported",
            "status": "unsupported",
            "prediction": None,
            "confidence": None,
            "top_predictions": [],
            "image_checks": None,
            "message": message,
        }

    try:
        result = analyze(data, grain_type)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc
    except (FileNotFoundError, RuntimeError) as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Disease detection model unavailable: {exc}",
        ) from exc

    report = DiseaseReport(
        user_id=user.id,
        grain_type=grain_type,
        mode=result["mode"],
        predicted_class=result["prediction"],
        confidence=result["confidence"],
        notes=result["message"],
    )

    db.add(report)
    db.commit()
    db.refresh(report)

    return {
        "report_id": report.id,
        "grain_type": grain_type,
        "image_subject": image_subject,
        **result,
    }


@router.get("/history")
def history(
    db: Session = Depends(get_db),
    user: User = Depends(who),
):
    rows = db.scalars(
        select(DiseaseReport)
        .where(DiseaseReport.user_id == user.id)
        .order_by(DiseaseReport.created_at.desc())
        .limit(50)
    )

    return [
        {
            "id": row.id,
            "grain_type": row.grain_type,
            "mode": row.mode,
            "predicted_class": row.predicted_class,
            "confidence": row.confidence,
            "notes": row.notes,
            "created_at": row.created_at,
        }
        for row in rows
    ]

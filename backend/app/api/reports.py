from io import BytesIO
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from app.api.deps import current_user
from app.database.session import get_db
from app.models.models import (
    DiseaseReport,
    Inquiry,
    Listing,
    Order,
    SensorReading,
    User,
)

router = APIRouter(prefix="/api/reports", tags=["reports"])

REPORT_TYPES = {
    "overview": "Overall system summary",
    "disease": "Disease inspection report",
    "environment": "Environmental monitoring report",
    "storage": "Storage assessment report",
    "marketplace": "Marketplace activity report",
}


def _count(db: Session, model) -> int:
    return int(
        db.scalar(select(func.count()).select_from(model)) or 0
    )


def _paragraph(value, style):
    return Paragraph(escape(str(value or "-")), style)


def _build_pdf(title: str, sections: list[tuple[str, list[tuple[str, str]]]]):
    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=title,
        author="Grain Intelligence",
    )

    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="ReportTitle",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=20,
            leading=25,
            textColor=colors.HexColor("#174D38"),
            alignment=TA_LEFT,
            spaceAfter=8,
        )
    )
    styles.add(
        ParagraphStyle(
            name="ReportSection",
            parent=styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=16,
            textColor=colors.HexColor("#174D38"),
            spaceBefore=12,
            spaceAfter=6,
        )
    )
    styles.add(
        ParagraphStyle(
            name="ReportBody",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=9,
            leading=13,
        )
    )
    styles.add(
        ParagraphStyle(
            name="ReportSmall",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=8,
            leading=11,
            textColor=colors.HexColor("#555555"),
        )
    )

    story = [
        Paragraph("GRAIN INTELLIGENCE", styles["ReportSection"]),
        Paragraph(escape(title), styles["ReportTitle"]),
        Paragraph(
            f"Generated: {datetime.now(timezone.utc).astimezone().strftime('%Y-%m-%d %H:%M %Z')}",
            styles["ReportSmall"],
        ),
        Spacer(1, 10),
    ]

    for section_title, rows in sections:
        story.append(Paragraph(escape(section_title), styles["ReportSection"]))

        table_data = [
            [
                Paragraph("<b>Metric</b>", styles["ReportBody"]),
                Paragraph("<b>Value</b>", styles["ReportBody"]),
            ]
        ]

        for label, value in rows:
            table_data.append([
                _paragraph(label, styles["ReportBody"]),
                _paragraph(value, styles["ReportBody"]),
            ])

        table = Table(
            table_data,
            colWidths=[65 * mm, 105 * mm],
            repeatRows=1,
        )
        table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8F1EB")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#174D38")),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D5DED8")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ])
        )
        story.extend([table, Spacer(1, 8)])

    story.extend([
        Spacer(1, 12),
        Paragraph(
            "Data transparency: this report reflects records available in the "
            "Grain Intelligence database at generation time. Missing records "
            "are not treated as zero measurements. Automated screening is not "
            "a substitute for laboratory testing, calibrated instruments, "
            "or qualified inspection.",
            styles["ReportSmall"],
        ),
    ])

    document.build(story)
    buffer.seek(0)
    return buffer


def _disease_rows(db: Session, user: User):
    records = list(
        db.scalars(
            select(DiseaseReport)
            .where(DiseaseReport.user_id == user.id)
            .order_by(DiseaseReport.created_at.desc())
            .limit(50)
        )
    )

    supported = [r for r in records if r.predicted_class]
    unsupported = [r for r in records if not r.predicted_class]

    rows = [
        ("Saved inspections shown", str(len(records))),
        ("Inspections with a prediction", str(len(supported))),
        ("Unsupported inspections", str(len(unsupported))),
    ]

    if supported:
        latest = supported[0]
        rows.extend([
            ("Latest crop", latest.grain_type),
            ("Latest predicted class", latest.predicted_class),
            (
                "Latest confidence",
                (
                    f"{latest.confidence * 100:.1f}%"
                    if latest.confidence is not None and latest.confidence <= 1
                    else (
                        f"{latest.confidence:.1f}"
                        if latest.confidence is not None
                        else "Not available"
                    )
                ),
            ),
            (
                "Latest inspection date",
                latest.created_at.isoformat() if latest.created_at else "Not available",
            ),
        ])
    else:
        rows.append(("Latest prediction", "No supported predictions recorded"))

    rows.append((
        "Scope",
        "Signed-in user's saved inspection history; latest 50 records.",
    ))
    rows.append((
        "Limitation",
        "Model output is an AI screening result, not a laboratory diagnosis.",
    ))

    return rows


def _environment_rows(db: Session):
    readings = list(
        db.scalars(
            select(SensorReading)
            .order_by(SensorReading.recorded_at.desc())
            .limit(1)
        )
    )

    if not readings:
        return [
            ("Stored sensor readings", "0"),
            ("Latest temperature", "Not available"),
            ("Latest humidity", "Not available"),
            ("Latest grain moisture", "Not available"),
            ("Data status", "No stored device readings"),
            (
                "Note",
                "The dashboard may display simulated values. They are not included as physical sensor measurements in this report.",
            ),
        ]

    reading = readings[0]
    return [
        ("Stored sensor readings", str(_count(db, SensorReading))),
        ("Latest temperature", f"{reading.temperature_c:.1f} °C"),
        ("Latest humidity", f"{reading.humidity_pct:.1f}%"),
        (
            "Latest grain moisture",
            (
                f"{reading.grain_moisture_pct:.1f}%"
                if reading.grain_moisture_pct is not None
                else "Not supplied"
            ),
        ),
        ("Reading source", reading.source),
        ("Device", reading.device_id),
        ("Location", reading.location or "Not supplied"),
        (
            "Recorded at",
            reading.recorded_at.isoformat() if reading.recorded_at else "Not available",
        ),
    ]


def _storage_rows(db: Session):
    reading = db.scalar(
        select(SensorReading)
        .order_by(SensorReading.recorded_at.desc())
        .limit(1)
    )

    if not reading:
        return [
            ("Stored sensor readings", "0"),
            ("Assessment result", "Not available"),
            (
                "Reason",
                "No stored device reading is available to assess.",
            ),
            (
                "Method",
                "The storage endpoint supports on-demand, rule-based screening from supplied inputs. Assessments are not stored as historical records.",
            ),
        ]

    flags = []
    score = 0

    if reading.humidity_pct >= 70:
        flags.append("Ambient humidity is high.")
        score += 2
    elif reading.humidity_pct >= 60:
        flags.append("Ambient humidity is elevated.")
        score += 1

    if reading.grain_moisture_pct is not None:
        if reading.grain_moisture_pct >= 14:
            flags.append("Grain moisture is elevated.")
            score += 3
        elif reading.grain_moisture_pct >= 12.5:
            flags.append("Check grain moisture against the applicable standard.")
            score += 1

    if reading.temperature_c >= 30:
        flags.append("Storage temperature is high.")
        score += 2
    elif reading.temperature_c >= 25:
        flags.append("Monitor temperature trends.")
        score += 1

    level = "high" if score >= 4 else "watch" if score >= 2 else "lower"

    return [
        ("Assessment basis", "Latest stored sensor reading"),
        ("Temperature", f"{reading.temperature_c:.1f} °C"),
        ("Humidity", f"{reading.humidity_pct:.1f}%"),
        (
            "Grain moisture",
            (
                f"{reading.grain_moisture_pct:.1f}%"
                if reading.grain_moisture_pct is not None
                else "Not supplied"
            ),
        ),
        ("Screening level", level.upper()),
        ("Threshold flags", " ".join(flags) if flags else "No threshold flags from supplied values."),
        (
            "Limitation",
            "Rule-based screening only. Not a trained predictive model, food-safety determination, or estimate of remaining shelf life.",
        ),
        (
            "Important",
            "Confirm readings with calibrated instruments and qualified inspection.",
        ),
    ]


def _marketplace_rows(db: Session):
    listing_count = _count(db, Listing)
    order_count = _count(db, Order)
    inquiry_count = _count(db, Inquiry)

    supply = db.scalar(
        select(func.coalesce(func.sum(Listing.quantity_tonnes), 0))
    ) or 0

    order_demand = db.scalar(
        select(func.coalesce(func.sum(Order.quantity_tonnes), 0))
        .where(Order.status.in_(["requested", "accepted", "completed"]))
    ) or 0

    return [
        ("Marketplace listings", str(listing_count)),
        ("Listed supply", f"{float(supply):,.2f} tonnes"),
        ("Orders recorded", str(order_count)),
        ("Ordered demand", f"{float(order_demand):,.2f} tonnes"),
        ("Buyer inquiries", str(inquiry_count)),
        (
            "Demand definition",
            "Sum of orders with requested, accepted, or completed status.",
        ),
        (
            "Inquiry treatment",
            "Buyer inquiries are counted separately and are not converted into tonnes.",
        ),
        (
            "Scope",
            "Aggregate marketplace database records at report generation time.",
        ),
    ]


@router.get("/{report_type}/pdf")
def generate_report(
    report_type: str,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    if report_type not in REPORT_TYPES:
        raise HTTPException(
            status_code=404,
            detail="Unknown report type.",
        )

    sections = []

    if report_type in ("overview", "disease"):
        sections.append((
            "Disease inspection",
            _disease_rows(db, user),
        ))

    if report_type in ("overview", "environment"):
        sections.append((
            "Environmental monitoring",
            _environment_rows(db),
        ))

    if report_type in ("overview", "storage"):
        sections.append((
            "Storage assessment",
            _storage_rows(db),
        ))

    if report_type in ("overview", "marketplace"):
        sections.append((
            "Marketplace activity",
            _marketplace_rows(db),
        ))

    title = REPORT_TYPES[report_type]
    pdf = _build_pdf(title, sections)

    filename = f"grain-intelligence-{report_type}-{datetime.now().strftime('%Y%m%d-%H%M%S')}.pdf"

    return StreamingResponse(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )
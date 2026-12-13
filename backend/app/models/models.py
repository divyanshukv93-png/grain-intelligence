from datetime import date, datetime, timezone
from sqlalchemy import Date, DateTime, UniqueConstraint, Text, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from app.database.session import Base

def now(): return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))  # farmer | seller | buyer | admin
    language: Mapped[str] = mapped_column(String(5), default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Listing(Base):
    __tablename__ = "marketplace_listings"
    id: Mapped[int] = mapped_column(primary_key=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    grain: Mapped[str] = mapped_column(String(40), index=True)
    quantity_tonnes: Mapped[float] = mapped_column(Float)
    price_per_quintal: Mapped[int] = mapped_column(Integer, index=True)
    location: Mapped[str] = mapped_column(String(120))
    certificate_source: Mapped[str | None] = mapped_column(String(20), nullable=True)  # ai_assessment | human_verified | lab_certified
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Inquiry(Base):
    __tablename__ = "buyer_inquiries"
    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("marketplace_listings.id"), index=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str] = mapped_column(String(1000))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class MarketPrice(Base):
    __tablename__ = "market_prices"

    __table_args__ = (
        UniqueConstraint(
            "state",
            "district",
            "commodity",
            "market",
            "arrival_date",
            "variety",
            "grade",
            name="uq_price",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    commodity: Mapped[str] = mapped_column(String(60), index=True)
    commodity_code: Mapped[str] = mapped_column(
        String(30), default="", nullable=False
    )

    state: Mapped[str] = mapped_column(String(60), index=True)
    district: Mapped[str] = mapped_column(String(80))
    market: Mapped[str] = mapped_column(String(100))

    variety: Mapped[str] = mapped_column(
        String(100), default="", nullable=False
    )
    grade: Mapped[str] = mapped_column(
        String(60), default="", nullable=False
    )

    min_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    modal_price: Mapped[float] = mapped_column(Float)

    arrival_date: Mapped[date] = mapped_column(Date, index=True)

    source: Mapped[str] = mapped_column(
        String(80), default="data.gov.in (AGMARKNET)"
    )
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now
    )

class DiseaseReport(Base):
    __tablename__ = "disease_reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    grain_type: Mapped[str] = mapped_column(String(20))
    mode: Mapped[str] = mapped_column(String(20))  # demo | trained
    predicted_class: Mapped[str | None] = mapped_column(String(60), nullable=True)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Certificate(Base):
    __tablename__ = "certificates"
    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("marketplace_listings.id"), index=True)
    issuer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    certificate_type: Mapped[str] = mapped_column(String(30), default="seller_declaration")
    status: Mapped[str] = mapped_column(String(20), default="issued")
    notes: Mapped[str] = mapped_column(Text, default="")
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("marketplace_listings.id"), index=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    quantity_tonnes: Mapped[float] = mapped_column(Float)
    agreed_price_per_quintal: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="requested")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

class SensorReading(Base):
    __tablename__ = "sensor_readings"
    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[str] = mapped_column(String(100), index=True)
    location: Mapped[str] = mapped_column(String(120), default="")
    temperature_c: Mapped[float] = mapped_column(Float)
    humidity_pct: Mapped[float] = mapped_column(Float)
    grain_moisture_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(20), default="live")
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class MarketImportJob(Base):
    __tablename__ = "market_import_jobs"

    __table_args__ = (
        UniqueConstraint(
            "state",
            "district",
            "commodity",
            name="uq_market_import_job",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    commodity: Mapped[str] = mapped_column(String(60), nullable=False)
    state: Mapped[str] = mapped_column(String(60), nullable=False)
    district: Mapped[str] = mapped_column(String(80), nullable=False)

    # Persistent pagination state
    next_offset: Mapped[int] = mapped_column(Integer, default=0)
    page_size: Mapped[int] = mapped_column(Integer, default=500)
    target_records: Mapped[int] = mapped_column(Integer, default=10000)

    # Job status: pending | running | completed | failed
    status: Mapped[str] = mapped_column(
        String(20), default="pending", index=True
    )

    # Cumulative import statistics
    pages_fetched: Mapped[int] = mapped_column(Integer, default=0)
    fetched: Mapped[int] = mapped_column(Integer, default=0)
    inserted: Mapped[int] = mapped_column(Integer, default=0)
    skipped: Mapped[int] = mapped_column(Integer, default=0)
    invalid: Mapped[int] = mapped_column(Integer, default=0)

    last_error: Mapped[str] = mapped_column(
        Text, default="", nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now, onupdate=now
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

class CedaMarketPrice(Base):
    __tablename__ = "ceda_market_prices"

    __table_args__ = (
        UniqueConstraint(
            "commodity_id",
            "state_id",
            "district_id",
            "market_id",
            "arrival_date",
            name="uq_ceda_market_price",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    commodity_id: Mapped[int] = mapped_column(Integer, index=True)
    commodity: Mapped[str] = mapped_column(String(120), index=True)

    state_id: Mapped[int] = mapped_column(Integer, default=0, index=True)
    state: Mapped[str] = mapped_column(String(100), default="All India")

    district_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    district: Mapped[str | None] = mapped_column(String(120), nullable=True)

    market_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    market: Mapped[str | None] = mapped_column(String(150), nullable=True)

    arrival_date: Mapped[date] = mapped_column(Date, index=True)

    min_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    modal_price: Mapped[float] = mapped_column(Float)

    aggregation_level: Mapped[str] = mapped_column(
        String(20),
        default="national",
        index=True,
    )

    source: Mapped[str] = mapped_column(
        String(80),
        default="CEDA-Agmarknet",
    )

    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=now,
    )


class CedaMarketQuantity(Base):
    __tablename__ = "ceda_market_quantities"

    __table_args__ = (
        UniqueConstraint(
            "commodity_id",
            "state_id",
            "district_id",
            "market_id",
            "arrival_date",
            name="uq_ceda_market_quantity",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    commodity_id: Mapped[int] = mapped_column(Integer, index=True)
    commodity: Mapped[str] = mapped_column(String(120), index=True)

    state_id: Mapped[int] = mapped_column(Integer, default=0, index=True)
    state: Mapped[str] = mapped_column(String(100), default="All India")

    district_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    district: Mapped[str | None] = mapped_column(String(120), nullable=True)

    market_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    market: Mapped[str | None] = mapped_column(String(150), nullable=True)

    arrival_date: Mapped[date] = mapped_column(Date, index=True)

    quantity: Mapped[float] = mapped_column(Float)

    aggregation_level: Mapped[str] = mapped_column(
        String(20),
        default="national",
        index=True,
    )

    quantity_unit: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    source: Mapped[str] = mapped_column(
        String(80),
        default="CEDA-Agmarknet",
    )

    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=now,
    )


class CedaCommodity(Base):
    __tablename__ = "ceda_commodities"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    commodity_id: Mapped[int] = mapped_column(
        Integer,
        unique=True,
        index=True,
    )
    commodity_name: Mapped[str] = mapped_column(
        String(120),
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=now,
        onupdate=now,
    )


class CedaGeography(Base):
    __tablename__ = "ceda_geographies"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)

    state_id: Mapped[int] = mapped_column(Integer, index=True)
    state_name: Mapped[str] = mapped_column(String(100), index=True)

    district_id: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    district_name: Mapped[str] = mapped_column(String(120), index=True)

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=now,
        onupdate=now,
    )

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.core.config import get_settings
from app.core.database import Base

settings = get_settings()


def make_geom_column():
    if settings.is_postgres:
        from geoalchemy2 import Geometry
        return Column(Geometry("POINT", srid=4326), nullable=True)
    return Column(String(120), nullable=True)


def utcnow():
    return datetime.now(timezone.utc)


# ============================================================
# Core User & Auth Models
# ============================================================


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="USER")  # USER | ADMIN
    is_active = Column(Boolean, nullable=False, default=True)
    is_suspended = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    reports = relationship("Report", back_populates="user")
    safety_reports = relationship("SafetyReport", back_populates="user")
    feedbacks = relationship("Feedback", back_populates="user", cascade="all, delete-orphan")
    ai_analyses = relationship("AIAnalysis", back_populates="user", cascade="all, delete-orphan")
    ai_conversations = relationship("AIConversation", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    refresh_tokens = relationship("RefreshToken", back_populates="user", cascade="all, delete-orphan")


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    full_name = Column(String(150), nullable=False, default="Азамат")
    phone = Column(String(30), nullable=True)
    city = Column(String(100), nullable=True, default="Қызылорда")
    language = Column(String(10), nullable=False, default="kk")
    theme = Column(String(10), nullable=False, default="light")  # light | dark
    notifications_enabled = Column(Boolean, nullable=False, default=True)
    ai_consent_given = Column(Boolean, nullable=False, default=False)
    save_ai_history = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="profile")


# ============================================================
# Kyzylorda City Safety GIS Models
# ============================================================


class CityArea(Base):
    __tablename__ = "city_areas"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(60), unique=True, nullable=False, index=True)
    name_kk = Column(String(120), nullable=False)
    city = Column(String(80), nullable=False, default="Қызылорда")
    center_lat = Column(Float, nullable=False)
    center_lng = Column(Float, nullable=False)
    radius_m = Column(Integer, nullable=False, default=700)
    description_kk = Column(Text, nullable=True)
    geom = make_geom_column()

    safety_reports = relationship("SafetyReport", back_populates="area")

    __table_args__ = (
        Index("ix_city_areas_lat_lng", "center_lat", "center_lng"),
    )


class GeographicalLayer(Base):
    __tablename__ = "geographical_layers"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(40), unique=True, nullable=False, index=True)
    # lighting | incidents | road_safety | public_safety
    name_kk = Column(String(120), nullable=False)
    description_kk = Column(Text, nullable=True)
    color = Column(String(20), nullable=False, default="#14283F")
    icon = Column(String(50), nullable=False, default="layers")
    is_default_visible = Column(Boolean, nullable=False, default=True)
    sort_order = Column(Integer, nullable=False, default=0)

    categories = relationship("IncidentCategory", back_populates="layer", cascade="all, delete-orphan")
    safety_reports = relationship("SafetyReport", back_populates="layer")


class IncidentCategory(Base):
    __tablename__ = "incident_categories"

    id = Column(Integer, primary_key=True, index=True)
    layer_id = Column(Integer, ForeignKey("geographical_layers.id", ondelete="CASCADE"), nullable=False, index=True)
    slug = Column(String(60), unique=True, nullable=False, index=True)
    name_kk = Column(String(150), nullable=False)
    description_kk = Column(Text, nullable=True)
    color = Column(String(20), nullable=False, default="#14283F")
    icon = Column(String(50), nullable=False, default="alert-circle")
    is_sensitive = Column(Boolean, nullable=False, default=False)
    default_recommendation_kk = Column(Text, nullable=True)

    layer = relationship("GeographicalLayer", back_populates="categories")
    safety_reports = relationship("SafetyReport", back_populates="category")


class SafetyReport(Base):
    __tablename__ = "safety_reports"

    id = Column(Integer, primary_key=True, index=True)
    tracking_code = Column(String(24), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    layer_id = Column(Integer, ForeignKey("geographical_layers.id", ondelete="RESTRICT"), nullable=False, index=True)
    category_id = Column(Integer, ForeignKey("incident_categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    area_id = Column(Integer, ForeignKey("city_areas.id", ondelete="SET NULL"), nullable=True, index=True)

    title = Column(String(220), nullable=False)
    description = Column(Text, nullable=False)
    approx_location = Column(String(255), nullable=True)  # Public area / street intersection (never private home address)
    latitude = Column(Float, nullable=False, index=True)
    longitude = Column(Float, nullable=False, index=True)
    geom = make_geom_column()

    # Aggregated display for sensitive incidents (privacy protection)
    is_aggregated_area = Column(Boolean, nullable=False, default=False)
    area_radius_m = Column(Integer, nullable=False, default=250)

    # Statuses: Жаңа, Тексерілуде, Расталды, Шешілді, Қабылданбады
    status = Column(String(30), nullable=False, default="Жаңа", index=True)
    # Verification: Тексерілуде, Расталды, Қабылданбады
    verification_status = Column(String(30), nullable=False, default="Тексерілуде", index=True)
    # Data reliability source:
    # "Ресми дерек" | "Расталған азаматтық хабарлама" | "Тексерілмеген хабарлама" | "Белгісіз ақпарат"
    data_source = Column(String(60), nullable=False, default="Тексерілмеген хабарлама", index=True)

    recommendation_kk = Column(Text, nullable=True)
    incident_datetime = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    is_anonymous = Column(Boolean, nullable=False, default=False)
    is_demo = Column(Boolean, nullable=False, default=False)
    contact_info = Column(String(150), nullable=True)  # Private: visible only to owner & admin
    admin_notes = Column(Text, nullable=True)
    photo_path = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="safety_reports")
    layer = relationship("GeographicalLayer", back_populates="safety_reports")
    category = relationship("IncidentCategory", back_populates="safety_reports")
    area = relationship("CityArea", back_populates="safety_reports")
    lighting_detail = relationship("LightingReport", back_populates="safety_report", uselist=False, cascade="all, delete-orphan")
    verifications = relationship("ReportVerification", back_populates="safety_report", cascade="all, delete-orphan")
    status_history = relationship("ReportStatusHistory", back_populates="safety_report", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_safety_reports_lat_lng", "latitude", "longitude"),
        Index("ix_safety_reports_layer_ver", "layer_id", "verification_status"),
    )


class LightingReport(Base):
    __tablename__ = "lighting_reports"

    id = Column(Integer, primary_key=True, index=True)
    safety_report_id = Column(Integer, ForeignKey("safety_reports.id", ondelete="CASCADE"), unique=True, nullable=False)
    # working | insufficient | not_working | unknown
    lighting_status = Column(String(30), nullable=False, default="not_working", index=True)
    street_segment = Column(String(220), nullable=True)
    affected_poles = Column(Integer, nullable=True)
    reported_at_night = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    safety_report = relationship("SafetyReport", back_populates="lighting_detail")


class ReportVerification(Base):
    __tablename__ = "report_verifications"

    id = Column(Integer, primary_key=True, index=True)
    safety_report_id = Column(Integer, ForeignKey("safety_reports.id", ondelete="CASCADE"), nullable=False, index=True)
    verified_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    previous_verification = Column(String(30), nullable=True)
    new_verification = Column(String(30), nullable=False)
    data_source = Column(String(60), nullable=False, default="Расталған азаматтық хабарлама")
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    safety_report = relationship("SafetyReport", back_populates="verifications")


# ============================================================
# Existing General Report Models (Preserved for compatibility)
# ============================================================


class ReportCategory(Base):
    __tablename__ = "report_categories"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(50), unique=True, nullable=False, index=True)
    name_kk = Column(String(120), nullable=False)
    icon = Column(String(60), nullable=False, default="alert-circle")
    color = Column(String(20), nullable=False, default="#14283F")
    description_kk = Column(Text, nullable=True)

    reports = relationship("Report", back_populates="category")


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    tracking_code = Column(String(24), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    category_id = Column(Integer, ForeignKey("report_categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="Жаңа", index=True)
    verification_level = Column(String(30), nullable=False, default="Тексерілуде", index=True)
    is_anonymous = Column(Boolean, nullable=False, default=False)
    is_demo = Column(Boolean, nullable=False, default=False)
    contact_info = Column(String(150), nullable=True)
    admin_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="reports")
    category = relationship("ReportCategory", back_populates="reports")
    location = relationship("ReportLocation", back_populates="report", uselist=False, cascade="all, delete-orphan")
    attachments = relationship("ReportAttachment", back_populates="report", cascade="all, delete-orphan")
    status_history = relationship("ReportStatusHistory", back_populates="report", cascade="all, delete-orphan")


class ReportLocation(Base):
    __tablename__ = "report_locations"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), unique=True, nullable=False)
    latitude = Column(Float, nullable=False, index=True)
    longitude = Column(Float, nullable=False, index=True)
    address = Column(String(255), nullable=True)
    city = Column(String(100), nullable=True, index=True)
    district = Column(String(120), nullable=True)
    geom = make_geom_column()

    report = relationship("Report", back_populates="location")

    __table_args__ = (
        Index("ix_report_locations_lat_lon", "latitude", "longitude"),
    )


class ReportAttachment(Base):
    __tablename__ = "report_attachments"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    file_path = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=False)
    mime_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    report = relationship("Report", back_populates="attachments")


class ReportStatusHistory(Base):
    __tablename__ = "report_status_history"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=True, index=True)
    safety_report_id = Column(Integer, ForeignKey("safety_reports.id", ondelete="CASCADE"), nullable=True, index=True)
    changed_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    previous_status = Column(String(30), nullable=True)
    new_status = Column(String(30), nullable=False)
    previous_verification = Column(String(30), nullable=True)
    new_verification = Column(String(30), nullable=True)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    report = relationship("Report", back_populates="status_history")
    safety_report = relationship("SafetyReport", back_populates="status_history")


# ============================================================
# Feedback, AI, Notifications, Audit Logs, Refresh Tokens
# ============================================================


class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    category = Column(String(80), nullable=False, default="Жалпы пікір")
    message = Column(Text, nullable=False)
    rating = Column(Integer, nullable=False, default=5)
    status = Column(String(30), nullable=False, default="Жаңа", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="feedbacks")
    responses = relationship("AdminResponse", back_populates="feedback", cascade="all, delete-orphan")


class AdminResponse(Base):
    __tablename__ = "admin_responses"

    id = Column(Integer, primary_key=True, index=True)
    feedback_id = Column(Integer, ForeignKey("feedback.id", ondelete="CASCADE"), nullable=False, index=True)
    admin_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    response_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    feedback = relationship("Feedback", back_populates="responses")


class AIAnalysis(Base):
    __tablename__ = "ai_analyses"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    source_type = Column(String(20), nullable=False, default="sms")
    input_preview = Column(String(160), nullable=True)
    phone_number = Column(String(40), nullable=True)
    risk_score = Column(Integer, nullable=False, default=0)
    risk_level = Column(String(40), nullable=False)
    indicators = Column(JSON, nullable=False, default=list)
    explanation_kk = Column(Text, nullable=False)
    recommendations_kk = Column(Text, nullable=False)
    next_steps_kk = Column(JSON, nullable=False, default=list)
    is_preliminary = Column(Boolean, nullable=False, default=True)
    provider = Column(String(30), nullable=False, default="fallback")
    saved_by_user = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    user = relationship("User", back_populates="ai_analyses")


class AIConversation(Base):
    __tablename__ = "ai_conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    title = Column(String(200), nullable=False, default="Қауіпсіздік кеңесі")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="ai_conversations")
    messages = relationship("AIMessage", back_populates="conversation", cascade="all, delete-orphan")


class AIMessage(Base):
    __tablename__ = "ai_messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("ai_conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    sender = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    is_preliminary = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    conversation = relationship("AIConversation", back_populates="messages")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    target_role = Column(String(20), nullable=False, default="USER", index=True)
    title_kk = Column(String(200), nullable=False)
    body_kk = Column(Text, nullable=False)
    notification_type = Column(String(40), nullable=False, default="system")
    related_id = Column(Integer, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False, index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    user = relationship("User", back_populates="notifications")


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    admin_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action_type = Column(String(60), nullable=False, index=True)
    target_type = Column(String(40), nullable=False)
    target_id = Column(Integer, nullable=False)
    previous_status = Column(String(60), nullable=True)
    new_status = Column(String(60), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="refresh_tokens")

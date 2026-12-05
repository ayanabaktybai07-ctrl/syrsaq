from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator

# Kyzylorda City Service Area Bounds (44.8488, 65.4823 center)
KYZYLORDA_LAT_MIN = 44.72
KYZYLORDA_LAT_MAX = 44.98
KYZYLORDA_LNG_MIN = 65.32
KYZYLORDA_LNG_MAX = 65.66


# --- Auth ---
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=150)
    city: Optional[str] = Field(default="Қызылорда", max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    role: str
    user_id: int


# --- User & Profile ---
class UserProfileOut(BaseModel):
    full_name: str
    phone: Optional[str] = None
    city: Optional[str] = None
    language: str
    theme: str
    notifications_enabled: bool
    ai_consent_given: bool
    save_ai_history: bool

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: int
    email: str
    role: str
    is_active: bool
    is_suspended: bool
    created_at: datetime
    profile: Optional[UserProfileOut] = None

    model_config = {"from_attributes": True}


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=30)
    city: Optional[str] = Field(default=None, max_length=100)
    language: Optional[str] = Field(default=None, pattern="^(kk|ru)$")
    theme: Optional[str] = Field(default=None, pattern="^(light|dark)$")
    notifications_enabled: Optional[bool] = None
    ai_consent_given: Optional[bool] = None
    save_ai_history: Optional[bool] = None


# --- Kyzylorda City Safety Map Schemas ---
class CityAreaOut(BaseModel):
    id: int
    slug: str
    name_kk: str
    city: str
    center_lat: float
    center_lng: float
    radius_m: int
    description_kk: Optional[str] = None
    report_count: Optional[int] = None

    model_config = {"from_attributes": True}


class IncidentCategoryOut(BaseModel):
    id: int
    layer_id: int
    layer_slug: Optional[str] = None
    slug: str
    name_kk: str
    description_kk: Optional[str] = None
    color: str
    icon: str
    is_sensitive: bool
    default_recommendation_kk: Optional[str] = None

    model_config = {"from_attributes": True}


class GeographicalLayerOut(BaseModel):
    id: int
    slug: str
    name_kk: str
    description_kk: Optional[str] = None
    color: str
    icon: str
    is_default_visible: bool
    sort_order: int
    report_count: int = 0
    categories: List[IncidentCategoryOut] = []

    model_config = {"from_attributes": True}


class LightingReportIn(BaseModel):
    lighting_status: str = Field(default="not_working", pattern="^(working|insufficient|not_working|unknown)$")
    street_segment: Optional[str] = Field(default=None, max_length=220)
    affected_poles: Optional[int] = Field(default=None, ge=0, le=500)
    reported_at_night: bool = True


class LightingReportOut(LightingReportIn):
    id: int
    updated_at: datetime

    model_config = {"from_attributes": True}


class SafetyReportCreate(BaseModel):
    category_id: int
    area_id: Optional[int] = None
    title: Optional[str] = Field(default=None, max_length=220)
    description: str = Field(min_length=8, max_length=4000)
    approx_location: Optional[str] = Field(default=None, max_length=255)
    latitude: float
    longitude: float
    incident_datetime: Optional[datetime] = None
    is_anonymous: bool = False
    contact_info: Optional[str] = Field(default=None, max_length=150)
    lighting: Optional[LightingReportIn] = None

    @field_validator("latitude")
    @classmethod
    def validate_kyzylorda_lat(cls, v: float) -> float:
        if not (KYZYLORDA_LAT_MIN <= v <= KYZYLORDA_LAT_MAX):
            raise ValueError("Координаттар Қызылорда қаласының аумағында болуы тиіс.")
        return v

    @field_validator("longitude")
    @classmethod
    def validate_kyzylorda_lng(cls, v: float) -> float:
        if not (KYZYLORDA_LNG_MIN <= v <= KYZYLORDA_LNG_MAX):
            raise ValueError("Координаттар Қызылорда қаласының аумағында болуы тиіс.")
        return v


class SafetyReportModerationUpdate(BaseModel):
    status: str
    verification_status: Optional[str] = None
    data_source: Optional[str] = None
    recommendation_kk: Optional[str] = Field(default=None, max_length=1500)
    admin_notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        allowed = {"Жаңа", "Тексерілуде", "Расталды", "Шешілді", "Қабылданбады"}
        if v not in allowed:
            raise ValueError(f"Рұқсат етілген мәртебелер: {', '.join(allowed)}")
        return v

    @field_validator("verification_status")
    @classmethod
    def validate_ver(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        allowed = {"Тексерілуде", "Расталды", "Қабылданбады"}
        if v not in allowed:
            raise ValueError(f"Рұқсат етілген растау деңгейлері: {', '.join(allowed)}")
        return v

    @field_validator("data_source")
    @classmethod
    def validate_source(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        allowed = {
            "Ресми дерек",
            "Расталған азаматтық хабарлама",
            "Тексерілмеген хабарлама",
            "Белгісіз ақпарат",
        }
        if v not in allowed:
            raise ValueError(f"Рұқсат етілген дереккөздер: {', '.join(allowed)}")
        return v


class SafetyReportOut(BaseModel):
    id: int
    tracking_code: str
    layer_id: int
    layer_slug: str
    layer_name_kk: str
    category_id: int
    category_slug: str
    category_name_kk: str
    category_color: str
    category_icon: str
    area_id: Optional[int] = None
    area_name_kk: Optional[str] = None
    title: str
    description: str
    approx_location: Optional[str] = None
    latitude: float
    longitude: float
    is_aggregated_area: bool
    area_radius_m: int
    status: str
    verification_status: str
    data_source: str
    recommendation_kk: Optional[str] = None
    incident_datetime: datetime
    is_anonymous: bool
    is_demo: bool
    photo_path: Optional[str] = None
    lighting_status: Optional[str] = None
    lighting_detail: Optional[LightingReportOut] = None
    admin_notes: Optional[str] = None
    contact_info: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    distance_km: Optional[float] = None


class KyzylordaMonitoringDashboardOut(BaseModel):
    total_reports_kyzylorda: int
    lighting_reports_count: int
    incident_reports_count: int
    road_safety_reports_count: int
    public_safety_reports_count: int
    awaiting_verification_count: int
    verified_reports_count: int
    resolved_reports_count: int
    reports_by_neighborhood: List[dict[str, Any]]
    reports_by_layer: List[dict[str, Any]]
    reports_by_category: List[dict[str, Any]]
    reports_over_time: List[dict[str, Any]]
    hotspot_areas: List[dict[str, Any]]


# --- Legacy Categories & Reports (Preserved) ---
class ReportCategoryOut(BaseModel):
    id: int
    slug: str
    name_kk: str
    icon: str
    color: str
    description_kk: Optional[str] = None

    model_config = {"from_attributes": True}


class ReportLocationIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    address: Optional[str] = Field(default=None, max_length=255)
    city: Optional[str] = Field(default="Қызылорда", max_length=100)
    district: Optional[str] = Field(default=None, max_length=120)


class ReportLocationOut(ReportLocationIn):
    id: int

    model_config = {"from_attributes": True}


class ReportAttachmentOut(BaseModel):
    id: int
    file_name: str
    mime_type: str
    file_size: int
    file_path: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ReportCreate(BaseModel):
    category_id: int
    title: str = Field(min_length=4, max_length=200)
    description: str = Field(min_length=10, max_length=4000)
    is_anonymous: bool = False
    contact_info: Optional[str] = Field(default=None, max_length=150)
    location: Optional[ReportLocationIn] = None


class ReportStatusUpdate(BaseModel):
    status: str
    verification_level: Optional[str] = None
    admin_notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        allowed = {"Жаңа", "Қаралуда", "Тексерілуде", "Расталды", "Шешілді", "Қабылданбады"}
        if v not in allowed:
            raise ValueError(f"Рұқсат етілген мәртебелер: {', '.join(allowed)}")
        return v

    @field_validator("verification_level")
    @classmethod
    def validate_verification(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        allowed = {"Тексерілуде", "Расталды", "Қабылданбады"}
        if v not in allowed:
            raise ValueError(f"Рұқсат етілген растау деңгейлері: {', '.join(allowed)}")
        return v


class ReportOut(BaseModel):
    id: int
    tracking_code: str
    user_id: Optional[int] = None
    category_id: int
    category: Optional[ReportCategoryOut] = None
    title: str
    description: str
    status: str
    verification_level: str
    is_anonymous: bool
    is_demo: bool
    contact_info: Optional[str] = None
    admin_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    location: Optional[ReportLocationOut] = None
    attachments: List[ReportAttachmentOut] = []

    model_config = {"from_attributes": True}


# --- AI ---
class AnalyzeMessageRequest(BaseModel):
    text: str = Field(min_length=2, max_length=5000)
    source_type: str = Field(default="sms", pattern="^(sms|whatsapp|phone|image)$")
    phone_number: Optional[str] = Field(default=None, max_length=40)
    consent_external_ai: bool = False
    save_to_history: bool = False


class AnalyzeMessageResponse(BaseModel):
    analysis_id: Optional[int] = None
    risk_score: int = Field(ge=0, le=100)
    risk_level: str
    indicators: List[str]
    explanation_kk: str
    next_steps_kk: List[str]
    recommendations_kk: str
    is_preliminary: bool
    provider: str
    disclaimer_kk: str


class AIChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=3000)
    conversation_id: Optional[int] = None
    consent_external_ai: bool = False


class AIChatMessageOut(BaseModel):
    id: int
    sender: str
    content: str
    is_preliminary: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AIChatResponse(BaseModel):
    conversation_id: int
    reply: str
    is_preliminary: bool
    provider: str
    suggested_questions: List[str]


# --- Feedback ---
class FeedbackCreate(BaseModel):
    category: str = Field(default="Жалпы пікір", max_length=80)
    message: str = Field(min_length=5, max_length=3000)
    rating: int = Field(ge=1, le=5, default=5)


class AdminResponseOut(BaseModel):
    id: int
    admin_id: Optional[int] = None
    response_text: str
    created_at: datetime

    model_config = {"from_attributes": True}


class FeedbackOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    user_email: Optional[str] = None
    category: str
    message: str
    rating: int
    status: str
    created_at: datetime
    updated_at: datetime
    responses: List[AdminResponseOut] = []

    model_config = {"from_attributes": True}


class AdminFeedbackUpdate(BaseModel):
    status: str
    response_text: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        allowed = {"Жаңа", "Қаралуда", "Жауап берілді", "Жабылды"}
        if v not in allowed:
            raise ValueError(f"Рұқсат етілген мәртебелер: {', '.join(allowed)}")
        return v


# --- Notifications ---
class NotificationOut(BaseModel):
    id: int
    title_kk: str
    body_kk: str
    notification_type: str
    related_id: Optional[int] = None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Admin ---
class AdminUserUpdate(BaseModel):
    is_suspended: Optional[bool] = None
    is_active: Optional[bool] = None


class AdminAuditLogOut(BaseModel):
    id: int
    admin_id: Optional[int] = None
    action_type: str
    target_type: str
    target_id: int
    previous_status: Optional[str] = None
    new_status: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminDashboardOut(BaseModel):
    total_users: int
    total_reports: int
    new_reports: int
    under_review_reports: int
    confirmed_reports: int
    total_ai_analyses: int
    high_risk_analyses: int
    recent_feedback_count: int
    reports_by_category: List[dict[str, Any]]
    reports_by_region: List[dict[str, Any]]
    reports_over_time: List[dict[str, Any]]
    ai_risk_distribution: List[dict[str, Any]]
    user_activity: List[dict[str, Any]]

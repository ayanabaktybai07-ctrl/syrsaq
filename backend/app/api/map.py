import math
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user
from app.models.models import (
    CityArea,
    GeographicalLayer,
    IncidentCategory,
    LightingReport,
    Notification,
    ReportStatusHistory,
    SafetyReport,
    User,
)
from app.schemas.schemas import (
    KYZYLORDA_LAT_MAX,
    KYZYLORDA_LAT_MIN,
    KYZYLORDA_LNG_MAX,
    KYZYLORDA_LNG_MIN,
    CityAreaOut,
    GeographicalLayerOut,
    IncidentCategoryOut,
    LightingReportOut,
    SafetyReportCreate,
    SafetyReportOut,
)

router = APIRouter(prefix="/map", tags=["Қызылорда қауіпсіздік картасы"])
settings = get_settings()

KYZYLORDA_CENTER_LAT = 44.8488
KYZYLORDA_CENTER_LNG = 65.4823
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _find_nearest_area(db: Session, lat: float, lng: float) -> Optional[CityArea]:
    areas = db.query(CityArea).all()
    if not areas:
        return None
    best = min(areas, key=lambda a: _haversine_km(lat, lng, a.center_lat, a.center_lng))
    return best


def serialize_safety_report(
    report: SafetyReport,
    distance_km: Optional[float] = None,
    include_private: bool = False,
) -> SafetyReportOut:
    # Privacy protection: aggregate sensitive incident coordinates to ~200-300m area
    lat = report.latitude
    lng = report.longitude
    approx_loc = report.approx_location
    if report.is_aggregated_area and not include_private:
        lat = round(lat, 3)
        lng = round(lng, 3)
        if report.area:
            approx_loc = f"{report.area.name_kk} аумағы (шамамен)"
        else:
            approx_loc = "Қызылорда қаласы (жалпыланған аумақ)"

    lighting_status = report.lighting_detail.lighting_status if report.lighting_detail else None
    lighting_out = (
        LightingReportOut.model_validate(report.lighting_detail)
        if report.lighting_detail
        else None
    )

    return SafetyReportOut(
        id=report.id,
        tracking_code=report.tracking_code,
        layer_id=report.layer_id,
        layer_slug=report.layer.slug,
        layer_name_kk=report.layer.name_kk,
        category_id=report.category_id,
        category_slug=report.category.slug,
        category_name_kk=report.category.name_kk,
        category_color=report.category.color,
        category_icon=report.category.icon,
        area_id=report.area_id,
        area_name_kk=report.area.name_kk if report.area else "Қызылорда",
        title=report.title,
        description=report.description,
        approx_location=approx_loc,
        latitude=lat,
        longitude=lng,
        is_aggregated_area=report.is_aggregated_area,
        area_radius_m=report.area_radius_m,
        status=report.status,
        verification_status=report.verification_status,
        data_source=report.data_source,
        recommendation_kk=report.recommendation_kk or report.category.default_recommendation_kk,
        incident_datetime=report.incident_datetime,
        is_anonymous=report.is_anonymous,
        is_demo=report.is_demo,
        photo_path=report.photo_path,
        lighting_status=lighting_status,
        lighting_detail=lighting_out,
        admin_notes=report.admin_notes if include_private else None,
        contact_info=report.contact_info if include_private else None,
        created_at=report.created_at,
        updated_at=report.updated_at,
        distance_km=round(distance_km, 2) if distance_km is not None else None,
    )


@router.get("/config")
def get_kyzylorda_map_config():
    return {
        "city": "Қызылорда қаласы",
        "center": {"latitude": KYZYLORDA_CENTER_LAT, "longitude": KYZYLORDA_CENTER_LNG},
        "default_zoom": 13,
        "min_zoom": 11,
        "max_zoom": 18,
        "bounds": {
            "south": KYZYLORDA_LAT_MIN,
            "north": KYZYLORDA_LAT_MAX,
            "west": KYZYLORDA_LNG_MIN,
            "east": KYZYLORDA_LNG_MAX,
        },
        "legend": [
            {"color": "#D4A017", "icon": "bulb-off", "label_kk": "Жарықтандыру жеткіліксіз / өшірулі"},
            {"color": "#37846A", "icon": "bulb-on", "label_kk": "Расталған жұмыс істейтін жарықтандыру"},
            {"color": "#B94B4B", "icon": "shield-alert", "label_kk": "Расталған немесе жалпыланған оқиға аумағы"},
            {"color": "#D97736", "icon": "walk", "label_kk": "Жол қауіпсіздігі мәселесі"},
            {"color": "#6B5B95", "icon": "eye", "label_kk": "Қоғамдық қауіпсіздік хабарламасы"},
            {"color": "#64748B", "icon": "help-circle", "label_kk": "Тексерілмеген немесе дерегі белгісіз"},
        ],
        "disclaimer_kk": (
            "Карта ақпараттық-мониторингтік құрал болып табылады және шұғыл қызмет жүйесін алмастырмайды. "
            "Деректер ресми ақпарат, расталған азаматтық хабарламалар және тексерілудегі өтініштер ретінде бөлінеді. "
            "Шұғыл жағдайда 102 немесе 112 нөміріне қоңырау шалыңыз."
        ),
    }


@router.get("/layers", response_model=List[GeographicalLayerOut])
def get_map_layers(db: Session = Depends(get_db)):
    layers = (
        db.query(GeographicalLayer)
        .options(joinedload(GeographicalLayer.categories))
        .order_by(GeographicalLayer.sort_order.asc())
        .all()
    )
    counts = dict(
        db.query(SafetyReport.layer_id, func.count(SafetyReport.id))
        .filter(
            SafetyReport.verification_status != "Қабылданбады",
            SafetyReport.latitude >= KYZYLORDA_LAT_MIN,
            SafetyReport.latitude <= KYZYLORDA_LAT_MAX,
            SafetyReport.longitude >= KYZYLORDA_LNG_MIN,
            SafetyReport.longitude <= KYZYLORDA_LNG_MAX,
        )
        .group_by(SafetyReport.layer_id)
        .all()
    )

    out: List[GeographicalLayerOut] = []
    for layer in layers:
        cats = [
            IncidentCategoryOut(
                id=c.id,
                layer_id=c.layer_id,
                layer_slug=layer.slug,
                slug=c.slug,
                name_kk=c.name_kk,
                description_kk=c.description_kk,
                color=c.color,
                icon=c.icon,
                is_sensitive=c.is_sensitive,
                default_recommendation_kk=c.default_recommendation_kk,
            )
            for c in sorted(layer.categories, key=lambda x: x.id)
        ]
        out.append(
            GeographicalLayerOut(
                id=layer.id,
                slug=layer.slug,
                name_kk=layer.name_kk,
                description_kk=layer.description_kk,
                color=layer.color,
                icon=layer.icon,
                is_default_visible=layer.is_default_visible,
                sort_order=layer.sort_order,
                report_count=counts.get(layer.id, 0),
                categories=cats,
            )
        )
    return out


@router.get("/areas", response_model=List[CityAreaOut])
def get_kyzylorda_areas(db: Session = Depends(get_db)):
    areas = db.query(CityArea).order_by(CityArea.name_kk.asc()).all()
    counts = dict(
        db.query(SafetyReport.area_id, func.count(SafetyReport.id))
        .filter(SafetyReport.verification_status != "Қабылданбады")
        .group_by(SafetyReport.area_id)
        .all()
    )
    return [
        CityAreaOut(
            id=a.id,
            slug=a.slug,
            name_kk=a.name_kk,
            city=a.city,
            center_lat=a.center_lat,
            center_lng=a.center_lng,
            radius_m=a.radius_m,
            description_kk=a.description_kk,
            report_count=counts.get(a.id, 0),
        )
        for a in areas
    ]


@router.get("/reports", response_model=List[SafetyReportOut])
def get_kyzylorda_map_reports(
    layers: Optional[str] = Query(default=None, description="Comma-separated layer slugs"),
    category_id: Optional[int] = Query(default=None),
    area_id: Optional[int] = Query(default=None),
    verification_status: Optional[str] = Query(default=None),
    lighting_status: Optional[str] = Query(default=None),
    night_mode: bool = Query(default=False),
    days: Optional[int] = Query(default=None, ge=1, le=365),
    search: Optional[str] = Query(default=None),
    include_unverified: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    q = (
        db.query(SafetyReport)
        .join(GeographicalLayer, SafetyReport.layer_id == GeographicalLayer.id)
        .join(IncidentCategory, SafetyReport.category_id == IncidentCategory.id)
        .outerjoin(CityArea, SafetyReport.area_id == CityArea.id)
        .outerjoin(LightingReport, SafetyReport.id == LightingReport.safety_report_id)
        .options(
            joinedload(SafetyReport.layer),
            joinedload(SafetyReport.category),
            joinedload(SafetyReport.area),
            joinedload(SafetyReport.lighting_detail),
        )
        .filter(
            SafetyReport.verification_status != "Қабылданбады",
            SafetyReport.latitude >= KYZYLORDA_LAT_MIN,
            SafetyReport.latitude <= KYZYLORDA_LAT_MAX,
            SafetyReport.longitude >= KYZYLORDA_LNG_MIN,
            SafetyReport.longitude <= KYZYLORDA_LNG_MAX,
        )
    )

    if not include_unverified:
        q = q.filter(SafetyReport.verification_status == "Расталды")

    if verification_status:
        q = q.filter(SafetyReport.verification_status == verification_status)

    if layers:
        layer_slugs = [s.strip() for s in layers.split(",") if s.strip()]
        if layer_slugs:
            q = q.filter(GeographicalLayer.slug.in_(layer_slugs))

    if night_mode:
        # Night mode prioritizes lighting layer & poorly-lit road crossings
        q = q.filter(
            (GeographicalLayer.slug == "lighting")
            | (IncidentCategory.slug == "poorly-lit-crossing")
            | (SafetyReport.verification_status == "Расталды")
        )

    if category_id:
        q = q.filter(SafetyReport.category_id == category_id)
    if area_id:
        q = q.filter(SafetyReport.area_id == area_id)
    if lighting_status:
        q = q.filter(LightingReport.lighting_status == lighting_status)
    if days:
        since = datetime.now(timezone.utc) - timedelta(days=days)
        q = q.filter(SafetyReport.created_at >= since)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(
            SafetyReport.title.ilike(term)
            | SafetyReport.description.ilike(term)
            | SafetyReport.approx_location.ilike(term)
            | CityArea.name_kk.ilike(term)
            | IncidentCategory.name_kk.ilike(term)
        )

    items = q.order_by(SafetyReport.created_at.desc()).limit(250).all()
    return [serialize_safety_report(item) for item in items]


@router.get("/reports/nearby", response_model=List[SafetyReportOut])
def get_nearby_kyzylorda_reports(
    lat: float = Query(default=KYZYLORDA_CENTER_LAT),
    lng: float = Query(default=KYZYLORDA_CENTER_LNG),
    radius_km: float = Query(default=3.0, ge=0.2, le=20.0),
    db: Session = Depends(get_db),
):
    items = (
        db.query(SafetyReport)
        .options(
            joinedload(SafetyReport.layer),
            joinedload(SafetyReport.category),
            joinedload(SafetyReport.area),
            joinedload(SafetyReport.lighting_detail),
        )
        .filter(
            SafetyReport.verification_status != "Қабылданбады",
            SafetyReport.latitude >= KYZYLORDA_LAT_MIN,
            SafetyReport.latitude <= KYZYLORDA_LAT_MAX,
            SafetyReport.longitude >= KYZYLORDA_LNG_MIN,
            SafetyReport.longitude <= KYZYLORDA_LNG_MAX,
        )
        .all()
    )
    nearby = []
    for item in items:
        dist = _haversine_km(lat, lng, item.latitude, item.longitude)
        if dist <= radius_km:
            nearby.append(serialize_safety_report(item, distance_km=dist))
    nearby.sort(key=lambda r: r.distance_km or 0.0)
    return nearby


@router.get("/reports/my", response_model=List[SafetyReportOut])
def get_my_city_safety_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(SafetyReport)
        .options(
            joinedload(SafetyReport.layer),
            joinedload(SafetyReport.category),
            joinedload(SafetyReport.area),
            joinedload(SafetyReport.lighting_detail),
        )
        .filter(SafetyReport.user_id == current_user.id)
        .order_by(SafetyReport.created_at.desc())
        .all()
    )
    return [serialize_safety_report(item, include_private=True) for item in items]


@router.post("/reports", response_model=SafetyReportOut, status_code=status.HTTP_201_CREATED)
def create_kyzylorda_safety_report(
    payload: SafetyReportCreate,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    category = (
        db.query(IncidentCategory)
        .options(joinedload(IncidentCategory.layer))
        .filter(IncidentCategory.id == payload.category_id)
        .first()
    )
    if not category:
        raise HTTPException(status_code=404, detail="Таңдалған мәселе санаты табылмады.")

    area = None
    if payload.area_id:
        area = db.query(CityArea).filter(CityArea.id == payload.area_id).first()
    if not area:
        area = _find_nearest_area(db, payload.latitude, payload.longitude)

    title = payload.title.strip() if payload.title and payload.title.strip() else category.name_kk
    tracking_code = f"QZ-{secrets.token_hex(3).upper()}"

    geom_val = None
    if settings.is_postgres:
        geom_val = f"SRID=4326;POINT({payload.longitude} {payload.latitude})"

    report = SafetyReport(
        tracking_code=tracking_code,
        user_id=None if (payload.is_anonymous or not current_user) else current_user.id,
        layer_id=category.layer_id,
        category_id=category.id,
        area_id=area.id if area else None,
        title=title,
        description=payload.description.strip(),
        approx_location=payload.approx_location.strip() if payload.approx_location else (area.name_kk if area else "Қызылорда"),
        latitude=payload.latitude,
        longitude=payload.longitude,
        geom=geom_val,
        is_aggregated_area=category.is_sensitive,
        area_radius_m=300 if category.is_sensitive else 120,
        status="Жаңа",
        verification_status="Тексерілуде",
        data_source="Тексерілмеген хабарлама",
        recommendation_kk=category.default_recommendation_kk,
        incident_datetime=payload.incident_datetime or datetime.now(timezone.utc),
        is_anonymous=payload.is_anonymous or current_user is None,
        is_demo=False,
        contact_info=None if payload.is_anonymous else payload.contact_info,
    )
    db.add(report)
    db.flush()

    if category.layer.slug == "lighting":
        inferred_status = "not_working"
        if category.slug == "lighting-insufficient":
            inferred_status = "insufficient"
        elif category.slug == "lighting-working":
            inferred_status = "working"
        elif category.slug == "lighting-unknown":
            inferred_status = "unknown"

        l_status = payload.lighting.lighting_status if payload.lighting else inferred_status
        db.add(
            LightingReport(
                safety_report_id=report.id,
                lighting_status=l_status,
                street_segment=(payload.lighting.street_segment if payload.lighting else None) or report.approx_location,
                affected_poles=payload.lighting.affected_poles if payload.lighting else None,
                reported_at_night=payload.lighting.reported_at_night if payload.lighting else True,
            )
        )

    db.add(
        ReportStatusHistory(
            safety_report_id=report.id,
            changed_by_id=current_user.id if current_user else None,
            previous_status=None,
            new_status="Жаңа",
            previous_verification=None,
            new_verification="Тексерілуде",
            note="Қызылорда қауіпсіздік картасына азаматтық хабарлама тіркелді.",
        )
    )

    db.add(
        Notification(
            user_id=None,
            target_role="ADMIN",
            title_kk="Қызылорда картасына жаңа хабарлама түсті",
            body_kk=f"{area.name_kk if area else 'Қызылорда'}: «{title}» ({tracking_code})",
            notification_type="kyzylorda_report",
            related_id=report.id,
        )
    )

    db.commit()
    db.refresh(report)
    # Reload relationships for serialization
    full = (
        db.query(SafetyReport)
        .options(
            joinedload(SafetyReport.layer),
            joinedload(SafetyReport.category),
            joinedload(SafetyReport.area),
            joinedload(SafetyReport.lighting_detail),
        )
        .filter(SafetyReport.id == report.id)
        .first()
    )
    return serialize_safety_report(full, include_private=True)


@router.post("/reports/{report_id}/photo")
async def upload_safety_report_photo(
    report_id: int,
    file: UploadFile = File(...),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    report = db.query(SafetyReport).filter(SafetyReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Хабарлама табылмады.")
    if report.user_id is not None and (not current_user or (current_user.id != report.user_id and current_user.role != "ADMIN")):
        raise HTTPException(status_code=403, detail="Фото жүктеуге рұқсат жоқ.")
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Тек JPEG, PNG немесе WEBP форматындағы фото жүктеңіз.")

    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"Файл көлемі {settings.MAX_UPLOAD_SIZE_MB} МБ-тан аспауы тиіс.")

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    ext = os.path.splitext(file.filename or "photo.jpg")[1] or ".jpg"
    safe_name = f"kyzylorda_{report_id}_{secrets.token_hex(6)}{ext}"
    with open(os.path.join(settings.UPLOAD_DIR, safe_name), "wb") as f:
        f.write(content)

    report.photo_path = f"/uploads/{safe_name}"
    db.commit()
    return {"photo_path": report.photo_path}

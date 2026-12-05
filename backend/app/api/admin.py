from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.api.map import serialize_safety_report
from app.core.database import get_db
from app.core.security import require_admin
from app.models.models import (
    AIAnalysis,
    AdminAuditLog,
    AdminResponse,
    CityArea,
    Feedback,
    GeographicalLayer,
    IncidentCategory,
    Notification,
    Report,
    ReportStatusHistory,
    ReportVerification,
    SafetyReport,
    User,
)
from app.schemas.schemas import (
    AdminAuditLogOut,
    AdminDashboardOut,
    AdminFeedbackUpdate,
    AdminUserUpdate,
    FeedbackOut,
    KyzylordaMonitoringDashboardOut,
    NotificationOut,
    ReportOut,
    ReportStatusUpdate,
    SafetyReportModerationUpdate,
    SafetyReportOut,
    UserOut,
)

router = APIRouter(prefix="/admin", tags=["Әкімшілік панель"])


@router.get("/dashboard", response_model=AdminDashboardOut)
def get_dashboard(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_reports = db.query(func.count(SafetyReport.id)).scalar() or 0
    new_reports = db.query(func.count(SafetyReport.id)).filter(SafetyReport.status == "Жаңа").scalar() or 0
    under_review_reports = (
        db.query(func.count(SafetyReport.id)).filter(SafetyReport.status == "Тексерілуде").scalar() or 0
    )
    confirmed_reports = (
        db.query(func.count(SafetyReport.id)).filter(SafetyReport.verification_status == "Расталды").scalar() or 0
    )
    total_ai_analyses = db.query(func.count(AIAnalysis.id)).scalar() or 0
    high_risk_analyses = (
        db.query(func.count(AIAnalysis.id))
        .filter(AIAnalysis.risk_level.in_(["Жоғары қауіп", "Өте жоғары қауіп"]))
        .scalar()
        or 0
    )
    recent_feedback_count = db.query(func.count(Feedback.id)).filter(Feedback.status == "Жаңа").scalar() or 0

    layer_rows = (
        db.query(GeographicalLayer.name_kk, func.count(SafetyReport.id))
        .outerjoin(SafetyReport, GeographicalLayer.id == SafetyReport.layer_id)
        .group_by(GeographicalLayer.id, GeographicalLayer.name_kk)
        .all()
    )
    reports_by_category = [{"name": name, "count": count} for name, count in layer_rows]

    area_rows = (
        db.query(func.coalesce(CityArea.name_kk, "Қызылорда"), func.count(SafetyReport.id))
        .outerjoin(SafetyReport, CityArea.id == SafetyReport.area_id)
        .group_by(CityArea.id, CityArea.name_kk)
        .all()
    )
    reports_by_region = [{"region": name, "count": count} for name, count in area_rows if count > 0]

    now = datetime.now(timezone.utc)
    reports_over_time = []
    user_activity = []
    for i in range(6, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        r_count = (
            db.query(func.count(SafetyReport.id))
            .filter(SafetyReport.created_at >= day_start, SafetyReport.created_at < day_end)
            .scalar()
            or 0
        )
        u_count = (
            db.query(func.count(User.id))
            .filter(User.created_at >= day_start, User.created_at < day_end)
            .scalar()
            or 0
        )
        a_count = (
            db.query(func.count(AIAnalysis.id))
            .filter(AIAnalysis.created_at >= day_start, AIAnalysis.created_at < day_end)
            .scalar()
            or 0
        )
        label = day_start.strftime("%d.%m")
        reports_over_time.append({"date": label, "count": r_count})
        user_activity.append({"date": label, "users": u_count, "analyses": a_count})

    risk_rows = (
        db.query(AIAnalysis.risk_level, func.count(AIAnalysis.id))
        .group_by(AIAnalysis.risk_level)
        .all()
    )
    ai_risk_distribution = [{"level": level, "count": count} for level, count in risk_rows]

    return AdminDashboardOut(
        total_users=total_users,
        total_reports=total_reports,
        new_reports=new_reports,
        under_review_reports=under_review_reports,
        confirmed_reports=confirmed_reports,
        total_ai_analyses=total_ai_analyses,
        high_risk_analyses=high_risk_analyses,
        recent_feedback_count=recent_feedback_count,
        reports_by_category=reports_by_category,
        reports_by_region=reports_by_region,
        reports_over_time=reports_over_time,
        ai_risk_distribution=ai_risk_distribution,
        user_activity=user_activity,
    )


# ============================================================
# Kyzylorda City Safety Monitoring Endpoints
# ============================================================


@router.get("/kyzylorda/monitoring", response_model=KyzylordaMonitoringDashboardOut)
def kyzylorda_monitoring_stats(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    total = db.query(func.count(SafetyReport.id)).scalar() or 0

    def _layer_count(slug: str) -> int:
        return (
            db.query(func.count(SafetyReport.id))
            .join(GeographicalLayer, SafetyReport.layer_id == GeographicalLayer.id)
            .filter(GeographicalLayer.slug == slug)
            .scalar()
            or 0
        )

    lighting_count = _layer_count("lighting")
    incidents_count = _layer_count("incidents")
    road_count = _layer_count("road_safety")
    public_count = _layer_count("public_safety")

    awaiting_ver = (
        db.query(func.count(SafetyReport.id))
        .filter(SafetyReport.verification_status == "Тексерілуде")
        .scalar()
        or 0
    )
    verified_count = (
        db.query(func.count(SafetyReport.id))
        .filter(SafetyReport.verification_status == "Расталды")
        .scalar()
        or 0
    )
    resolved_count = (
        db.query(func.count(SafetyReport.id))
        .filter(SafetyReport.status == "Шешілді")
        .scalar()
        or 0
    )

    neighborhood_rows = (
        db.query(CityArea.id, CityArea.name_kk, func.count(SafetyReport.id))
        .outerjoin(SafetyReport, CityArea.id == SafetyReport.area_id)
        .group_by(CityArea.id, CityArea.name_kk)
        .order_by(func.count(SafetyReport.id).desc())
        .all()
    )
    reports_by_neighborhood = [
        {"area_id": aid, "neighborhood": name, "count": cnt}
        for aid, name, cnt in neighborhood_rows
        if cnt > 0
    ]

    layer_rows = (
        db.query(GeographicalLayer.slug, GeographicalLayer.name_kk, func.count(SafetyReport.id))
        .outerjoin(SafetyReport, GeographicalLayer.id == SafetyReport.layer_id)
        .group_by(GeographicalLayer.id, GeographicalLayer.slug, GeographicalLayer.name_kk)
        .order_by(GeographicalLayer.sort_order.asc())
        .all()
    )
    reports_by_layer = [{"slug": slug, "name": name, "count": cnt} for slug, name, cnt in layer_rows]

    cat_rows = (
        db.query(IncidentCategory.name_kk, func.count(SafetyReport.id))
        .join(SafetyReport, IncidentCategory.id == SafetyReport.category_id)
        .group_by(IncidentCategory.id, IncidentCategory.name_kk)
        .order_by(func.count(SafetyReport.id).desc())
        .limit(10)
        .all()
    )
    reports_by_category = [{"name": name, "count": cnt} for name, cnt in cat_rows]

    now = datetime.now(timezone.utc)
    reports_over_time = []
    for i in range(6, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        cnt = (
            db.query(func.count(SafetyReport.id))
            .filter(SafetyReport.created_at >= day_start, SafetyReport.created_at < day_end)
            .scalar()
            or 0
        )
        reports_over_time.append({"date": day_start.strftime("%d.%m"), "count": cnt})

    # Hotspots: ONLY areas with >= 2 verified unresolved reports (never single unverified reports)
    hotspot_rows = (
        db.query(CityArea.id, CityArea.name_kk, CityArea.center_lat, CityArea.center_lng, func.count(SafetyReport.id))
        .join(SafetyReport, CityArea.id == SafetyReport.area_id)
        .filter(
            SafetyReport.verification_status == "Расталды",
            SafetyReport.status != "Шешілді",
        )
        .group_by(CityArea.id, CityArea.name_kk, CityArea.center_lat, CityArea.center_lng)
        .having(func.count(SafetyReport.id) >= 2)
        .order_by(func.count(SafetyReport.id).desc())
        .all()
    )
    hotspot_areas = [
        {
            "area_id": aid,
            "neighborhood": name,
            "latitude": lat,
            "longitude": lng,
            "verified_count": cnt,
        }
        for aid, name, lat, lng, cnt in hotspot_rows
    ]

    return KyzylordaMonitoringDashboardOut(
        total_reports_kyzylorda=total,
        lighting_reports_count=lighting_count,
        incident_reports_count=incidents_count,
        road_safety_reports_count=road_count,
        public_safety_reports_count=public_count,
        awaiting_verification_count=awaiting_ver,
        verified_reports_count=verified_count,
        resolved_reports_count=resolved_count,
        reports_by_neighborhood=reports_by_neighborhood,
        reports_by_layer=reports_by_layer,
        reports_by_category=reports_by_category,
        reports_over_time=reports_over_time,
        hotspot_areas=hotspot_areas,
    )


@router.get("/kyzylorda/reports", response_model=List[SafetyReportOut])
def admin_list_kyzylorda_reports(
    layer_slug: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    area_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    verification_status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = (
        db.query(SafetyReport)
        .join(GeographicalLayer, SafetyReport.layer_id == GeographicalLayer.id)
        .options(
            joinedload(SafetyReport.layer),
            joinedload(SafetyReport.category),
            joinedload(SafetyReport.area),
            joinedload(SafetyReport.lighting_detail),
        )
    )
    if layer_slug:
        q = q.filter(GeographicalLayer.slug == layer_slug)
    if category_id:
        q = q.filter(SafetyReport.category_id == category_id)
    if area_id:
        q = q.filter(SafetyReport.area_id == area_id)
    if status:
        q = q.filter(SafetyReport.status == status)
    if verification_status:
        q = q.filter(SafetyReport.verification_status == verification_status)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(
            SafetyReport.title.ilike(term)
            | SafetyReport.tracking_code.ilike(term)
            | SafetyReport.description.ilike(term)
            | SafetyReport.approx_location.ilike(term)
        )
    items = q.order_by(SafetyReport.created_at.desc()).limit(300).all()
    return [serialize_safety_report(item, include_private=True) for item in items]


@router.patch("/kyzylorda/reports/{report_id}", response_model=SafetyReportOut)
def admin_moderate_kyzylorda_report(
    report_id: int,
    payload: SafetyReportModerationUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = (
        db.query(SafetyReport)
        .options(
            joinedload(SafetyReport.layer),
            joinedload(SafetyReport.category),
            joinedload(SafetyReport.area),
            joinedload(SafetyReport.lighting_detail),
        )
        .filter(SafetyReport.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Қызылорда қауіпсіздік хабарламасы табылмады.")

    prev_status = report.status
    prev_ver = report.verification_status

    report.status = payload.status
    if payload.verification_status:
        report.verification_status = payload.verification_status
    elif payload.status == "Расталды":
        report.verification_status = "Расталды"
    elif payload.status == "Қабылданбады":
        report.verification_status = "Қабылданбады"

    if payload.data_source:
        report.data_source = payload.data_source
    elif report.verification_status == "Расталды" and report.data_source == "Тексерілмеген хабарлама":
        report.data_source = "Расталған азаматтық хабарлама"

    if payload.recommendation_kk is not None:
        report.recommendation_kk = payload.recommendation_kk
    if payload.admin_notes is not None:
        report.admin_notes = payload.admin_notes

    db.add(
        ReportVerification(
            safety_report_id=report.id,
            verified_by_id=admin.id,
            previous_verification=prev_ver,
            new_verification=report.verification_status,
            data_source=report.data_source,
            notes=payload.admin_notes,
        )
    )
    db.add(
        ReportStatusHistory(
            safety_report_id=report.id,
            changed_by_id=admin.id,
            previous_status=prev_status,
            new_status=report.status,
            previous_verification=prev_ver,
            new_verification=report.verification_status,
            note=payload.admin_notes,
        )
    )
    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action_type="KYZYLORDA_REPORT_MODERATE",
            target_type="safety_report",
            target_id=report.id,
            previous_status=f"{prev_status} / {prev_ver}",
            new_status=f"{report.status} / {report.verification_status}",
            details=payload.admin_notes,
        )
    )
    if report.user_id:
        db.add(
            Notification(
                user_id=report.user_id,
                target_role="USER",
                title_kk="Қызылорда картасындағы өтінішіңіз жаңартылды",
                body_kk=f"{report.tracking_code}: жаңа мәртебе — «{report.status}» ({report.verification_status}).",
                notification_type="kyzylorda_report_update",
                related_id=report.id,
            )
        )

    db.commit()
    db.refresh(report)
    return serialize_safety_report(report, include_private=True)


# ============================================================
# Legacy General Reports & Core Admin Endpoints (Preserved)
# ============================================================


@router.get("/reports", response_model=List[ReportOut])
def admin_list_reports(
    status: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Report).options(
        joinedload(Report.category), joinedload(Report.location), joinedload(Report.attachments)
    )
    if status:
        q = q.filter(Report.status == status)
    if category_id:
        q = q.filter(Report.category_id == category_id)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(Report.title.ilike(term) | Report.tracking_code.ilike(term) | Report.description.ilike(term))
    return q.order_by(Report.created_at.desc()).limit(200).all()


@router.patch("/reports/{report_id}", response_model=ReportOut)
def admin_update_report(
    report_id: int,
    payload: ReportStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = (
        db.query(Report)
        .options(joinedload(Report.category), joinedload(Report.location), joinedload(Report.attachments))
        .filter(Report.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Өтініш табылмады.")

    prev_status = report.status
    prev_ver = report.verification_level

    report.status = payload.status
    if payload.verification_level:
        report.verification_level = payload.verification_level
    if payload.admin_notes is not None:
        report.admin_notes = payload.admin_notes

    db.add(
        ReportStatusHistory(
            report_id=report.id,
            changed_by_id=admin.id,
            previous_status=prev_status,
            new_status=report.status,
            previous_verification=prev_ver,
            new_verification=report.verification_level,
            note=payload.admin_notes,
        )
    )
    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action_type="REPORT_MODERATE",
            target_type="report",
            target_id=report.id,
            previous_status=f"{prev_status} / {prev_ver}",
            new_status=f"{report.status} / {report.verification_level}",
            details=payload.admin_notes,
        )
    )
    if report.user_id:
        db.add(
            Notification(
                user_id=report.user_id,
                target_role="USER",
                title_kk="Өтініш мәртебесі өзгертілді",
                body_kk=f"Өтініш ({report.tracking_code}): жаңа мәртебе — «{report.status}».",
                notification_type="report_update",
                related_id=report.id,
            )
        )

    db.commit()
    db.refresh(report)
    return report


@router.get("/users", response_model=List[UserOut])
def admin_list_users(
    search: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(User).options(joinedload(User.profile))
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(User.email.ilike(term))
    return q.order_by(User.created_at.desc()).limit(200).all()


@router.patch("/users/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).options(joinedload(User.profile)).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Пайдаланушы табылмады.")
    if user.id == admin.id and payload.is_suspended:
        raise HTTPException(status_code=400, detail="Өз тіркелгіңізді бұғаттай алмайсыз.")

    prev_state = "suspended" if user.is_suspended else "active"
    if payload.is_suspended is not None:
        user.is_suspended = payload.is_suspended
    if payload.is_active is not None:
        user.is_active = payload.is_active
    new_state = "suspended" if user.is_suspended else "active"

    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action_type="USER_STATUS_UPDATE",
            target_type="user",
            target_id=user.id,
            previous_status=prev_state,
            new_status=new_state,
            details=f"Пайдаланушы: {user.email}",
        )
    )
    db.commit()
    db.refresh(user)
    return user


@router.get("/feedback", response_model=List[FeedbackOut])
def admin_list_feedback(
    status: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Feedback).options(joinedload(Feedback.responses), joinedload(Feedback.user))
    if status:
        q = q.filter(Feedback.status == status)
    items = q.order_by(Feedback.created_at.desc()).limit(200).all()
    return [
        FeedbackOut(
            id=f.id,
            user_id=f.user_id,
            user_email=f.user.email if f.user else "Анонимді",
            category=f.category,
            message=f.message,
            rating=f.rating,
            status=f.status,
            created_at=f.created_at,
            updated_at=f.updated_at,
            responses=f.responses,
        )
        for f in items
    ]


@router.patch("/feedback/{feedback_id}", response_model=FeedbackOut)
def admin_update_feedback(
    feedback_id: int,
    payload: AdminFeedbackUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    fb = (
        db.query(Feedback)
        .options(joinedload(Feedback.responses), joinedload(Feedback.user))
        .filter(Feedback.id == feedback_id)
        .first()
    )
    if not fb:
        raise HTTPException(status_code=404, detail="Пікір табылмады.")

    prev_status = fb.status
    fb.status = payload.status

    if payload.response_text:
        db.add(AdminResponse(feedback_id=fb.id, admin_id=admin.id, response_text=payload.response_text))
        if fb.user_id:
            db.add(
                Notification(
                    user_id=fb.user_id,
                    target_role="USER",
                    title_kk="Пікіріңізге жауап берілді",
                    body_kk=payload.response_text[:180],
                    notification_type="feedback_reply",
                    related_id=fb.id,
                )
            )

    db.add(
        AdminAuditLog(
            admin_id=admin.id,
            action_type="FEEDBACK_UPDATE",
            target_type="feedback",
            target_id=fb.id,
            previous_status=prev_status,
            new_status=fb.status,
            details=payload.response_text,
        )
    )
    db.commit()
    db.refresh(fb)
    return FeedbackOut(
        id=fb.id,
        user_id=fb.user_id,
        user_email=fb.user.email if fb.user else "Анонимді",
        category=fb.category,
        message=fb.message,
        rating=fb.rating,
        status=fb.status,
        created_at=fb.created_at,
        updated_at=fb.updated_at,
        responses=fb.responses,
    )


@router.get("/notifications", response_model=List[NotificationOut])
def admin_notifications(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return (
        db.query(Notification)
        .filter(Notification.target_role == "ADMIN")
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )


@router.patch("/notifications/{notification_id}/read")
def admin_mark_notification_read(
    notification_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.target_role == "ADMIN")
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Хабарлама табылмады.")
    notif.is_read = True
    db.commit()
    return {"message": "Оқылды."}


@router.get("/audit-logs", response_model=List[AdminAuditLogOut])
def admin_audit_logs(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return db.query(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(200).all()

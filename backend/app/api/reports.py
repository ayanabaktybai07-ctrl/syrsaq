import os
import secrets
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, require_admin
from app.models.models import (
    AdminAuditLog,
    Notification,
    Report,
    ReportAttachment,
    ReportCategory,
    ReportLocation,
    ReportStatusHistory,
    User,
)
from app.schemas.schemas import (
    ReportAttachmentOut,
    ReportCategoryOut,
    ReportCreate,
    ReportOut,
    ReportStatusUpdate,
)

router = APIRouter(prefix="/reports", tags=["Хабарламалар мен өтініштер"])
settings = get_settings()

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _generate_tracking_code() -> str:
    return f"ZT-{secrets.token_hex(3).upper()}"


@router.get("/categories", response_model=List[ReportCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.query(ReportCategory).order_by(ReportCategory.id.asc()).all()


@router.post("", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def create_report(
    payload: ReportCreate,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    category = db.query(ReportCategory).filter(ReportCategory.id == payload.category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Таңдалған санат табылмады.")

    report = Report(
        tracking_code=_generate_tracking_code(),
        user_id=None if payload.is_anonymous or not current_user else current_user.id,
        category_id=payload.category_id,
        title=payload.title,
        description=payload.description,
        status="Жаңа",
        verification_level="Тексерілуде",
        is_anonymous=payload.is_anonymous or current_user is None,
        is_demo=False,
        contact_info=None if payload.is_anonymous else payload.contact_info,
    )
    db.add(report)
    db.flush()

    if payload.location:
        geom_val = None
        if settings.is_postgres:
            geom_val = f"SRID=4326;POINT({payload.location.longitude} {payload.location.latitude})"
        loc = ReportLocation(
            report_id=report.id,
            latitude=payload.location.latitude,
            longitude=payload.location.longitude,
            address=payload.location.address,
            city=payload.location.city,
            district=payload.location.district,
            geom=geom_val,
        )
        db.add(loc)

    db.add(
        ReportStatusHistory(
            report_id=report.id,
            changed_by_id=current_user.id if current_user else None,
            previous_status=None,
            new_status="Жаңа",
            previous_verification=None,
            new_verification="Тексерілуде",
            note="Өтініш тіркелді.",
        )
    )

    # Notify admins about new report
    db.add(
        Notification(
            user_id=None,
            target_role="ADMIN",
            title_kk="Жаңа қауіпсіздік хабарламасы",
            body_kk=f"«{report.title}» ({report.tracking_code}) тексеруді қажет етеді.",
            notification_type="new_report",
            related_id=report.id,
        )
    )

    db.commit()
    db.refresh(report)
    return report


@router.get("", response_model=List[ReportOut])
def list_public_reports(
    category_id: Optional[int] = Query(default=None),
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Report)
        .options(joinedload(Report.category), joinedload(Report.location), joinedload(Report.attachments))
        .filter(Report.verification_level == "Расталды")
    )
    if category_id:
        q = q.filter(Report.category_id == category_id)
    return q.order_by(Report.created_at.desc()).limit(limit).all()


@router.get("/my", response_model=List[ReportOut])
def list_my_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Report)
        .options(joinedload(Report.category), joinedload(Report.location), joinedload(Report.attachments))
        .filter(Report.user_id == current_user.id)
        .order_by(Report.created_at.desc())
        .all()
    )


@router.get("/{report_id}", response_model=ReportOut)
def get_report(
    report_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    report = (
        db.query(Report)
        .options(joinedload(Report.category), joinedload(Report.location), joinedload(Report.attachments))
        .filter(Report.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Хабарлама табылмады.")

    is_owner = current_user and report.user_id == current_user.id
    is_admin = current_user and current_user.role == "ADMIN"
    if report.verification_level != "Расталды" and not (is_owner or is_admin):
        raise HTTPException(status_code=403, detail="Бұл хабарламаны көруге рұқсат жоқ.")
    return report


@router.post("/{report_id}/attachments", response_model=ReportAttachmentOut)
async def upload_attachment(
    report_id: int,
    file: UploadFile = File(...),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Хабарлама табылмады.")
    if report.user_id is not None and (not current_user or (current_user.id != report.user_id and current_user.role != "ADMIN")):
        raise HTTPException(status_code=403, detail="Файл жүктеуге рұқсат жоқ.")

    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=400, detail="Тек JPEG, PNG немесе WEBP суреттеріне рұқсат етіледі.")

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(status_code=400, detail=f"Файл көлемі {settings.MAX_UPLOAD_SIZE_MB} МБ-тан аспауы тиіс.")

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    ext = os.path.splitext(file.filename or "image.jpg")[1] or ".jpg"
    safe_name = f"report_{report_id}_{secrets.token_hex(6)}{ext}"
    file_path = os.path.join(settings.UPLOAD_DIR, safe_name)
    with open(file_path, "wb") as f:
        f.write(content)

    att = ReportAttachment(
        report_id=report.id,
        file_path=f"/uploads/{safe_name}",
        file_name=file.filename or safe_name,
        mime_type=file.content_type,
        file_size=len(content),
    )
    db.add(att)
    db.commit()
    db.refresh(att)
    return att


@router.patch("/{report_id}/status", response_model=ReportOut)
def update_report_status(
    report_id: int,
    payload: ReportStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Хабарлама табылмады.")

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
            action_type="REPORT_STATUS_UPDATE",
            target_type="report",
            target_id=report.id,
            previous_status=f"{prev_status} ({prev_ver})",
            new_status=f"{report.status} ({report.verification_level})",
            details=payload.admin_notes,
        )
    )
    if report.user_id:
        db.add(
            Notification(
                user_id=report.user_id,
                target_role="USER",
                title_kk="Өтініш мәртебесі жаңартылды",
                body_kk=f"Сіздің {report.tracking_code} нөмірлі өтінішіңіз «{report.status}» мәртебесіне ауысты.",
                notification_type="report_update",
                related_id=report.id,
            )
        )

    db.commit()
    db.refresh(report)
    return report

from typing import List, Optional
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user
from app.models.models import Feedback, Notification, User
from app.schemas.schemas import FeedbackCreate, FeedbackOut

router = APIRouter(prefix="/feedback", tags=["Пікірлер мен ұсыныстар"])


@router.post("", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreate,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    fb = Feedback(
        user_id=current_user.id if current_user else None,
        category=payload.category,
        message=payload.message,
        rating=payload.rating,
        status="Жаңа",
    )
    db.add(fb)
    db.flush()

    db.add(
        Notification(
            user_id=None,
            target_role="ADMIN",
            title_kk="Жаңа пайдаланушы пікірі",
            body_kk=f"Санат: {fb.category} (Баға: {fb.rating}/5)",
            notification_type="new_feedback",
            related_id=fb.id,
        )
    )
    db.commit()
    db.refresh(fb)
    return FeedbackOut(
        id=fb.id,
        user_id=fb.user_id,
        user_email=current_user.email if current_user else None,
        category=fb.category,
        message=fb.message,
        rating=fb.rating,
        status=fb.status,
        created_at=fb.created_at,
        updated_at=fb.updated_at,
        responses=[],
    )


@router.get("/my", response_model=List[FeedbackOut])
def get_my_feedback(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(Feedback)
        .options(joinedload(Feedback.responses))
        .filter(Feedback.user_id == current_user.id)
        .order_by(Feedback.created_at.desc())
        .all()
    )
    return [
        FeedbackOut(
            id=f.id,
            user_id=f.user_id,
            user_email=current_user.email,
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

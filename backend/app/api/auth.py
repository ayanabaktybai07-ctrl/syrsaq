from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.limiter import limiter
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.models import RefreshToken, User, UserProfile
from app.schemas.schemas import LoginRequest, RefreshRequest, RegisterRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["Авторизация"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Бұл электрондық пошта бұрыннан тіркелген.",
        )

    user = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role="USER",
        is_active=True,
        is_suspended=False,
    )
    db.add(user)
    db.flush()

    profile = UserProfile(
        user_id=user.id,
        full_name=payload.full_name,
        city=payload.city or "Қызылорда",
        phone=payload.phone,
    )
    db.add(profile)

    raw_refresh, expires_at = create_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=hash_token(raw_refresh), expires_at=expires_at))
    db.commit()

    access_token = create_access_token(user.id, user.role)
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        role=user.role,
        user_id=user.id,
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("15/minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Электрондық пошта немесе құпиясөз қате.",
        )
    if user.is_suspended:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Тіркелгі уақытша бұғатталған.",
        )

    raw_refresh, expires_at = create_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=hash_token(raw_refresh), expires_at=expires_at))
    db.commit()

    access_token = create_access_token(user.id, user.role)
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        role=user.role,
        user_id=user.id,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(payload: RefreshRequest, db: Session = Depends(get_db)):
    token_h = hash_token(payload.refresh_token)
    rt = db.query(RefreshToken).filter(RefreshToken.token_hash == token_h, RefreshToken.revoked == False).first()
    if not rt:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Жарамсыз жаңарту токені.")

    expires_at = rt.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        rt.revoked = True
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Жаңарту токенінің мерзімі аяқталды.")

    user = db.query(User).filter(User.id == rt.user_id, User.is_active == True, User.is_suspended == False).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Пайдаланушы қолжетімсіз.")

    rt.revoked = True
    new_raw, new_exp = create_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=hash_token(new_raw), expires_at=new_exp))
    db.commit()

    return TokenResponse(
        access_token=create_access_token(user.id, user.role),
        refresh_token=new_raw,
        role=user.role,
        user_id=user.id,
    )


@router.post("/logout")
def logout(payload: RefreshRequest, db: Session = Depends(get_db)):
    token_h = hash_token(payload.refresh_token)
    rt = db.query(RefreshToken).filter(RefreshToken.token_hash == token_h).first()
    if rt:
        rt.revoked = True
        db.commit()
    return {"message": "Жүйеден сәтті шықтыңыз."}

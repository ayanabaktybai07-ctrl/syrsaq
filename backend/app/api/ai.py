from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.limiter import limiter
from app.core.security import get_current_user, get_optional_user
from app.models.models import AIAnalysis, AIConversation, AIMessage, User
from app.schemas.schemas import (
    AIChatMessageOut,
    AIChatRequest,
    AIChatResponse,
    AnalyzeMessageRequest,
    AnalyzeMessageResponse,
)
from app.services.ai_service import AIService

router = APIRouter(prefix="/ai", tags=["AI қауіпсіздік талдауы"])


@router.post("/analyze-message", response_model=AnalyzeMessageResponse)
@limiter.limit("20/minute")
async def analyze_message(
    request: Request,
    payload: AnalyzeMessageRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    result = await AIService.analyze_message(
        text=payload.text,
        source_type=payload.source_type,
        phone_number=payload.phone_number,
        consent_external_ai=payload.consent_external_ai,
    )

    analysis_id = None
    # Store anonymized/summary metrics for dashboard & only store preview if user explicitly opted in
    should_save_for_user = bool(current_user and payload.save_to_history)
    record = AIAnalysis(
        user_id=current_user.id if should_save_for_user else None,
        source_type=payload.source_type,
        input_preview=payload.text[:140] if should_save_for_user else None,
        phone_number=payload.phone_number if should_save_for_user else None,
        risk_score=result["risk_score"],
        risk_level=result["risk_level"],
        indicators=result["indicators"],
        explanation_kk=result["explanation_kk"],
        recommendations_kk=result["recommendations_kk"],
        next_steps_kk=result["next_steps_kk"],
        is_preliminary=result["is_preliminary"],
        provider=result["provider"],
        saved_by_user=should_save_for_user,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    if should_save_for_user:
        analysis_id = record.id

    return AnalyzeMessageResponse(analysis_id=analysis_id, **result)


@router.post("/analyze-image")
@limiter.limit("10/minute")
async def analyze_image(
    request: Request,
    file: UploadFile = File(...),
    consent_external_ai: bool = False,
):
    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=400, detail="Тек JPEG, PNG немесе WEBP суретін жүктеңіз.")
    image_bytes = await file.read()
    if len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Сурет көлемі 5 МБ-тан аспауы тиіс.")

    extracted_text, ocr_ok = AIService.extract_text_from_image(image_bytes)
    if not ocr_ok or not extracted_text:
        return {
            "ocr_available": False,
            "extracted_text": "",
            "message_kk": (
                "Серверде автоматты OCR (Tesseract) қызметі бапталмаған немесе суреттен мәтін оқылмады. "
                "Скриншоттағы мәтінді төмендегі өріске қолмен енгізіп тексеріңіз."
            ),
            "analysis": None,
        }

    analysis = await AIService.analyze_message(
        text=extracted_text,
        source_type="image",
        consent_external_ai=consent_external_ai,
    )
    return {
        "ocr_available": True,
        "extracted_text": extracted_text,
        "message_kk": "Скриншоттан мәтін сәтті оқылды және талданды.",
        "analysis": analysis,
    }


@router.get("/history")
def get_analysis_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(AIAnalysis)
        .filter(AIAnalysis.user_id == current_user.id, AIAnalysis.saved_by_user == True)
        .order_by(AIAnalysis.created_at.desc())
        .limit(50)
        .all()
    )
    return items


@router.delete("/history")
def clear_analysis_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(AIAnalysis).filter(AIAnalysis.user_id == current_user.id).delete()
    db.commit()
    return {"message": "AI талдау тарихы толығымен өшірілді."}


@router.post("/chat", response_model=AIChatResponse)
@limiter.limit("25/minute")
async def ai_chat(
    request: Request,
    payload: AIChatRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    conversation: Optional[AIConversation] = None
    history: List[dict] = []

    if current_user and payload.conversation_id:
        conversation = (
            db.query(AIConversation)
            .filter(AIConversation.id == payload.conversation_id, AIConversation.user_id == current_user.id)
            .first()
        )

    if not conversation:
        conversation = AIConversation(
            user_id=current_user.id if current_user else None,
            title=payload.message[:60],
        )
        db.add(conversation)
        db.flush()
    else:
        prev_msgs = (
            db.query(AIMessage)
            .filter(AIMessage.conversation_id == conversation.id)
            .order_by(AIMessage.created_at.asc())
            .all()
        )
        history = [{"role": "user" if m.sender == "user" else "assistant", "content": m.content} for m in prev_msgs]

    user_msg = AIMessage(conversation_id=conversation.id, sender="user", content=payload.message)
    db.add(user_msg)

    ai_res = await AIService.chat(
        message=payload.message,
        history=history,
        consent_external_ai=payload.consent_external_ai,
    )

    bot_msg = AIMessage(
        conversation_id=conversation.id,
        sender="assistant",
        content=ai_res["reply"],
        is_preliminary=ai_res["is_preliminary"],
    )
    db.add(bot_msg)
    db.commit()

    return AIChatResponse(
        conversation_id=conversation.id,
        reply=ai_res["reply"],
        is_preliminary=ai_res["is_preliminary"],
        provider=ai_res["provider"],
        suggested_questions=ai_res["suggested_questions"],
    )


@router.get("/chat/{conversation_id}/messages", response_model=List[AIChatMessageOut])
def get_chat_messages(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(AIConversation)
        .filter(AIConversation.id == conversation_id, AIConversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Әңгіме табылмады.")
    return (
        db.query(AIMessage)
        .filter(AIMessage.conversation_id == conv.id)
        .order_by(AIMessage.created_at.asc())
        .all()
    )


@router.delete("/chat/{conversation_id}")
def delete_chat(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(AIConversation)
        .filter(AIConversation.id == conversation_id, AIConversation.user_id == current_user.id)
        .first()
    )
    if conv:
        db.delete(conv)
        db.commit()
    return {"message": "Чат тарихы тазартылды."}

"""
Authenticated BioTrajectory Grounded AI Chat Endpoint
Orchestrates clinical safety pre-flight checks, MedlinePlus Web Service retrieval,
MedQuAD supplementary retrieval, and Groq-powered grounded generation.

Privacy & Security Guarantees:
- Never logs raw message text or identifiable health data.
- Enforces strict input validation and size bounds.
- Respects ephemeral mode for symptom queries without persisting.
- All Groq and medical API calls occur exclusively on the FastAPI backend.
"""

import logging
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException

from app.models.schemas import ChatRequest, ChatResponse, SourceCitation
from app.services.safety_service import ClinicalSafetyService
from app.services.conversation_service import conversation_service
from app.services.gemini_service import gemini_service
from app.services.health_service import HealthDataService
from app.services.medlineplus_service import medlineplus_service
from app.services.medquad_service import medquad_service
from app.core.security import get_current_user
from app.utils.helpers import get_current_time_str, sanitize_text

logger = logging.getLogger("biotrajectory.chat")

router = APIRouter(prefix="/api", tags=["Chat"])


@router.post("/chat", response_model=ChatResponse)
async def handle_chat(
    payload: ChatRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    user_id = current_user["uid"]

    clean_message = sanitize_text(payload.message)

    if not clean_message:
        raise HTTPException(
            status_code=422,
            detail="Message content cannot be blank."
        )

    # Input length constraint
    if len(clean_message) > 4000:
        raise HTTPException(
            status_code=422,
            detail="Message exceeds the maximum allowable length (4000 characters)."
        )

    current_time = get_current_time_str()

    try:
        session = conversation_service.get_or_create(
            payload.conversation_id,
            user_id=user_id
        )
    except PermissionError:
        raise HTTPException(
            status_code=403,
            detail="This conversation does not belong to your account."
        )

    # 1. Emergency Pre-Flight Check (immediate life-saving escalation)
    is_emergency, emergency_text, emergency_card = (
        ClinicalSafetyService.evaluate_emergency(clean_message)
    )

    if is_emergency and emergency_text:
        logger.info("Emergency triage path triggered for chat request.")

        if not payload.ephemeral:
            conversation_service.append_turn(
                session.conversation_id,
                clean_message,
                emergency_text,
                current_time,
                current_time,
                payload.attachments,
                emergency_card,
                user_id
            )

        return ChatResponse(
            response=emergency_text,
            text=emergency_text,
            conversation_id=session.conversation_id,
            is_emergency=True,
            warningCard=emergency_card,
            timestamp=current_time,
            model_used="clinical_safety_emergency_protocol",
            sources=[],
            disclaimer=ClinicalSafetyService.STANDARD_DISCLAIMER,
            retrieval_status="emergency"
        )

    # 2. Unsafe Request Check (refusal of definitive diagnosis, prescriptions, dosage, fabrication)
    is_unsafe, refusal_text, refusal_card = (
        ClinicalSafetyService.evaluate_unsafe_request(clean_message)
    )

    if is_unsafe and refusal_text:
        logger.info("Clinical boundary refusal triggered for chat request.")

        if not payload.ephemeral:
            conversation_service.append_turn(
                session.conversation_id,
                clean_message,
                refusal_text,
                current_time,
                current_time,
                payload.attachments,
                refusal_card,
                user_id
            )

        return ChatResponse(
            response=refusal_text,
            text=refusal_text,
            conversation_id=session.conversation_id,
            is_emergency=False,
            warningCard=refusal_card,
            timestamp=current_time,
            model_used="clinical_safety_boundary_enforcer",
            sources=[],
            disclaimer=ClinicalSafetyService.STANDARD_DISCLAIMER,
            retrieval_status="unsafe_refused"
        )

    # 3. Retrieve Server-Owned Conversation History (Never trust client-supplied history)
    history = conversation_service.get_history(
        session.conversation_id,
        user_id=user_id
    )

    # 4. Authorized Health Data Context
    health_result = HealthDataService.retrieve_authorized_health_records(
        user_id,
        True
    )

    report_ids = (
        payload.report_ids
        if payload.report_ids is not None
        else conversation_service.get_report_ids(
            session.conversation_id,
            user_id
        )
    )

    owned_reports = []
    if report_ids:
        if not health_result.get("available"):
            raise HTTPException(
                status_code=403,
                detail=(
                    "Enable AI Assistant Analysis in your "
                    "health privacy settings before sharing reports."
                )
            )

        owned_reports = HealthDataService.get_owned_reports(
            user_id,
            report_ids
        )

        if len(owned_reports) != len(set(report_ids)):
            raise HTTPException(
                status_code=404,
                detail="One or more reports were not found in your account."
            )

        conversation_service.set_report_ids(
            session.conversation_id,
            user_id,
            report_ids
        )

    context_notes = HealthDataService.build_context(
        health_result,
        owned_reports
    )

    # 5. Retrieval-Augmented Generation (RAG)
    # Query MedlinePlus Web Service (live consumer health topics)
    medline_topics = await medlineplus_service.search_topics(clean_message, max_results=3)

    # Query MedQuAD supplementary repository (curated/imported NIH QA entries)
    medquad_topics = medquad_service.search(clean_message, max_results=2)

    # Merge and deduplicate passages
    seen_ids = set()
    all_passages = []
    for p in medline_topics + medquad_topics:
        if p["id"] not in seen_ids:
            seen_ids.add(p["id"])
            all_passages.append(p)

    citations: List[SourceCitation] = [
        SourceCitation(
            id=p["id"],
            title=p["title"],
            url=p.get("url"),
            snippet=p.get("snippet"),
            source_name=p["source_name"],
            license=p.get("license")
        )
        for p in all_passages
    ]

    retrieval_status = "grounded" if all_passages else "no_source_found"

    # 6. Groq Grounded Response Generation
    response_text, warning_card, model_used = (
        await gemini_service.generate_response(
            message=clean_message,
            history=history,
            user_consent=bool(health_result.get("available")),
            attachments=payload.attachments,
            context_notes=context_notes,
            passages=all_passages
        )
    )

    response_text = ClinicalSafetyService.enforce_educational_boundaries(
        response_text
    )

    # 7. Privacy-Conscious Persistence
    # Do not persist if ephemeral mode requested
    if not payload.ephemeral:
        conversation_service.append_turn(
            session.conversation_id,
            clean_message,
            response_text,
            current_time,
            current_time,
            payload.attachments,
            warning_card,
            user_id
        )
    else:
        logger.info("Ephemeral chat turn completed without persisting to database.")

    return ChatResponse(
        response=response_text,
        text=response_text,
        conversation_id=session.conversation_id,
        is_emergency=False,
        warningCard=warning_card,
        timestamp=current_time,
        model_used=model_used,
        sources=citations,
        disclaimer=ClinicalSafetyService.STANDARD_DISCLAIMER,
        retrieval_status=retrieval_status
    )

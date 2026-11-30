"""
BioTrajectory Clinical Triage API Endpoints
Provides authenticated symptom triage backed by Infermedica API v3
and transparent service status indicators.
"""

import logging
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.security import get_current_user
from app.services.infermedica_service import infermedica_service
from app.utils.helpers import sanitize_text

logger = logging.getLogger("biotrajectory.triage")

router = APIRouter(prefix="/api/triage", tags=["Clinical Triage"])


class TriageRequest(BaseModel):
    symptoms: str = Field(..., min_length=2, max_length=1000, description="Free text description of symptoms")
    age: Optional[int] = Field(default=30, ge=1, le=120, description="Age in years")
    sex: Optional[str] = Field(default="male", description="Biological sex ('male' or 'female')")


class TriageResponse(BaseModel):
    configured: bool
    status: str
    triage_level: Optional[str] = None
    label: Optional[str] = None
    description: Optional[str] = None
    serious_symptoms: Optional[list] = None
    notice: Optional[str] = None
    evidence_count: int = 0


@router.get("/status")
async def get_triage_status() -> Dict[str, Any]:
    """Check clinical triage provider status without revealing credentials."""
    return infermedica_service.get_service_status()


@router.post("/evaluate", response_model=TriageResponse)
async def evaluate_symptoms(
    payload: TriageRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Evaluate symptoms with Infermedica v3 triage pipeline.
    Minimizes data sent (only age, sex, symptom phrase).
    If Infermedica is unconfigured, returns transparent status notice without faking output.
    """
    clean_symptoms = sanitize_text(payload.symptoms)
    if not clean_symptoms:
        raise HTTPException(status_code=422, detail="Symptom text cannot be blank.")

    result = await infermedica_service.triage_symptoms(
        symptom_text=clean_symptoms,
        age=payload.age or 30,
        sex=payload.sex or "male"
    )

    return TriageResponse(
        configured=result.get("configured", False),
        status=result.get("status", "unknown"),
        triage_level=result.get("triage_level"),
        label=result.get("label"),
        description=result.get("description"),
        serious_symptoms=result.get("serious_symptoms"),
        notice=result.get("notice"),
        evidence_count=result.get("evidence_count", 0)
    )

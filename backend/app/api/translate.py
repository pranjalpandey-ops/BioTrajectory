"""
BioTrajectory Translation API Route
Provides batched runtime language translation powered by Google Cloud Translation.
"""

import logging
from typing import List, Optional

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.translation_service import translation_service

logger = logging.getLogger("biotrajectory.translate_api")

router = APIRouter(prefix="/api/translate", tags=["Translation"])


class TranslationRequest(BaseModel):
    texts: Optional[List[str]] = Field(
        default=None,
        description="Batch of text strings to translate."
    )
    text: Optional[str] = Field(
        default=None,
        description="Single string to translate."
    )
    source_language: str = Field(
        default="en",
        pattern="^(en|hi)$",
        description="Source language code ('en' or 'hi')."
    )
    target_language: str = Field(
        default="hi",
        pattern="^(en|hi)$",
        description="Target language code ('en' or 'hi')."
    )


class TranslationResponse(BaseModel):
    translations: List[str]
    source_language: str
    target_language: str
    provider: str = "google-cloud-translation"


class TranslationStatusResponse(BaseModel):
    configured: bool
    provider: str = "google-cloud-translation"
    supported_languages: List[str] = ["en", "hi"]
    message: str


@router.get("/status", response_model=TranslationStatusResponse)
async def get_translation_status():
    """Check whether Google Cloud Translation provider is configured on the backend."""
    is_conf = translation_service.is_configured
    msg = (
        "Google Cloud Translation service is active and ready."
        if is_conf
        else "Google Cloud Translation credentials are not configured. The application operates in canonical English."
    )
    return {
        "configured": is_conf,
        "provider": "google-cloud-translation",
        "supported_languages": ["en", "hi"],
        "message": msg,
    }


@router.post("", response_model=TranslationResponse)
async def translate_text(req: TranslationRequest):
    """
    Translate text or a batch of text strings between English and Hindi at runtime.
    Validates batch limits and preserves order.
    """
    # Consolidate input into a list of strings
    input_strings: List[str] = []
    if req.texts is not None:
        input_strings = req.texts
    elif req.text is not None:
        input_strings = [req.text]
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Must provide either 'texts' (list) or 'text' (single string)."
        )

    if not input_strings:
        return {
            "translations": [],
            "source_language": req.source_language,
            "target_language": req.target_language,
            "provider": "google-cloud-translation",
        }

    translations = await translation_service.translate_batch(
        texts=input_strings,
        source_lang=req.source_language,
        target_lang=req.target_language
    )

    return {
        "translations": translations,
        "source_language": req.source_language,
        "target_language": req.target_language,
        "provider": "google-cloud-translation",
    }

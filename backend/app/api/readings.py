"""
BioTrajectory Health Readings API (AWS DynamoDB Workflow)
Authorized endpoints for storing, querying, and analyzing patient vital readings.
"""

import logging
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import get_current_user
from app.services.dynamodb_service import DynamoDBReadingService
from app.utils.helpers import get_current_iso_timestamp

logger = logging.getLogger("biotrajectory.api.readings")

router = APIRouter(prefix="/api/readings", tags=["AWS Health Readings"])


class ReadingInput(BaseModel):
    type: str = Field(..., description="Vital or clinical type: blood_pressure, heart_rate, oxygen_saturation, activity, urine_test")
    values: Dict[str, Any] = Field(..., description="Measurement key-value pairs (e.g. systolic, diastolic, pulse, bpm, spo2)")
    measuredAt: Optional[str] = Field(None, description="ISO-8601 measurement timestamp")
    source: Optional[str] = Field("manual", description="Source of reading: manual, imported, bluetooth_device")
    notes: Optional[str] = Field("", description="Optional notes")


class ReadingResponse(BaseModel):
    id: str
    userId: str
    type: str
    values: Dict[str, Any]
    measuredAt: str
    source: str
    notes: Optional[str] = ""
    createdAt: str
    storage: str


class TrendResponse(BaseModel):
    user_id: str
    readings_count: int
    storage_backend: str
    trajectory_status: str
    averages: Dict[str, Any]
    trend_direction: Dict[str, str]
    recent_trajectory: List[Dict[str, Any]]


class StorageStatusResponse(BaseModel):
    status: str
    table_name: str
    live_dynamodb_available: bool
    aws_region: str
    timestamp: str


@router.get("/status", response_model=StorageStatusResponse)
async def get_storage_status():
    """
    Public diagnostic check for the AWS DynamoDB workflow.
    Indicates whether live DynamoDB or in-memory simulation is active.
    """
    from app.core.config import settings

    is_live = DynamoDBReadingService.is_live_available()
    return StorageStatusResponse(
        status="live_dynamodb" if is_live else "in_memory_simulation",
        table_name=settings.DYNAMODB_TABLE_NAME,
        live_dynamodb_available=is_live,
        aws_region=settings.AWS_REGION,
        timestamp=get_current_iso_timestamp()
    )


@router.post("", response_model=ReadingResponse, status_code=status.HTTP_201_CREATED)
async def create_reading(
    reading: ReadingInput,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Record a new vital reading in Amazon DynamoDB.
    Authorized exclusively for the signed-in patient UID.
    """
    user_id = current_user.get("uid")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user identity required."
        )

    # Basic input sanitization
    allowed_types = {
        "blood_pressure",
        "heart_rate",
        "oxygen_saturation",
        "activity",
        "urine_test",
        "blood_test"
    }
    if reading.type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported reading type '{reading.type}'. Allowed: {', '.join(allowed_types)}"
        )

    if not reading.values or not isinstance(reading.values, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Valid measurement values are required."
        )

    try:
        saved_item = DynamoDBReadingService.save_reading(
            user_id=user_id,
            reading_data=reading.model_dump()
        )
        return ReadingResponse(**saved_item)
    except Exception as e:
        logger.error(f"Failed to persist reading to DynamoDB: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save health reading to AWS persistence."
        )


@router.get("", response_model=List[ReadingResponse])
async def list_readings(
    limit: int = Query(50, ge=1, le=500),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Query the authenticated patient's personal health readings from Amazon DynamoDB.
    Isolated strictly by the caller's partition key.
    """
    user_id = current_user.get("uid")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user identity required."
        )

    try:
        readings = DynamoDBReadingService.get_readings(user_id=user_id, limit=limit)
        return [ReadingResponse(**r) for r in readings]
    except Exception as e:
        logger.error(f"Failed to query readings: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve health readings from AWS persistence."
        )


@router.get("/trend", response_model=TrendResponse)
async def get_personal_trend(
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Compute authorized personal health trajectory trends from DynamoDB measurements.
    """
    user_id = current_user.get("uid")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user identity required."
        )

    try:
        trend = DynamoDBReadingService.get_personal_trend(user_id=user_id)
        return TrendResponse(**trend)
    except Exception as e:
        logger.error(f"Failed to compute trend: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to compute personal trajectory trend."
        )

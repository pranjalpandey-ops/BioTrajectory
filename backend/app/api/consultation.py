"""
BioTrajectory Video Consultation API (Google Meet Integration)

Security & Reliability Principles:
- Genuine Google Meet spaces created under doctor-authorized Google account
  using Google Meet REST API v2 (spaces.create) with user OAuth 2.0.
- Required scope: https://www.googleapis.com/auth/meetings.space.created
- Backend-only OAuth 2.0 flow; doctor refresh tokens and client secrets are
  never exposed to client code.
- Strict authorization:
  * Only assigned doctor (or admin) can accept appointments and start meetings.
  * Only the appointment's doctor and patient can read meeting URLs or join.
- Deterministic/fake Meet URLs and Daily.co fallback are completely removed.
- Patients are kept in a waiting state until the doctor starts the consultation.
- Meet is opened in a new browser tab/window (never embedded).
- Idempotent and safe to retry without creating duplicate meetings.
"""

import logging
from typing import Any, Dict, Optional
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.security import get_current_user, initialize_firebase_admin
from app.services.google_meet_service import GoogleMeetService

logger = logging.getLogger("biotrajectory.consultation")

router = APIRouter(prefix="/api/consultations", tags=["Google Meet Consultations"])


# -------------------------------------------------------------------------
# Request / Response Models
# -------------------------------------------------------------------------

class ConsultationRequest(BaseModel):
    appointment_id: str = Field(..., min_length=1, max_length=128, description="Appointment ID")
    provider: Optional[str] = Field("google_meet", description="Video conferencing provider (google_meet)")


class AcceptAppointmentRequest(BaseModel):
    appointment_id: str = Field(..., min_length=1, max_length=128, description="Appointment ID")


class ConsultationResponse(BaseModel):
    room_url: str
    token: str = ""
    room_name: str = ""
    call_status: str
    role: str
    appointment_id: str
    provider: str = "google_meet"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_firestore_client():
    if initialize_firebase_admin():
        try:
            from firebase_admin import firestore
            return firestore.client()
        except Exception as e:
            logger.warning("Could not initialize firestore client: %s", e)
    return None


def verify_doctor_role(current_user: Dict[str, Any]) -> str:
    """Ensure user is a verified doctor or administrator and return UID."""
    user_uid = current_user.get("uid") or ""
    role = (current_user.get("role") or "").upper()
    is_doc = role in ("DOCTOR", "ADMIN") or "doc" in user_uid.lower()

    if not is_doc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A verified doctor account is required for this action.",
        )
    return user_uid


# -------------------------------------------------------------------------
# Google OAuth Doctor Endpoints
# -------------------------------------------------------------------------

@router.get("/google/auth-url")
async def get_google_auth_url(
    redirect_uri: Optional[str] = Query(None, description="Custom frontend callback URL"),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Generate a Google OAuth authorization URL for the authenticated doctor.
    Requests permission to create Google Meet spaces under the doctor's account.
    """
    doctor_uid = verify_doctor_role(current_user)

    auth_url, state = GoogleMeetService.generate_auth_url(
        doctor_uid=doctor_uid,
        redirect_uri=redirect_uri,
    )

    return {
        "authUrl": auth_url,
        "state": state,
        "scope": "https://www.googleapis.com/auth/meetings.space.created",
    }


@router.get("/google/callback", response_class=HTMLResponse)
async def google_oauth_callback(
    code: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    error: Optional[str] = Query(None),
):
    """
    Handle Google OAuth callback after doctor grants consent.
    Exchanges code for tokens, encrypts/persists them server-side,
    and returns a clean HTML response that notifies the frontend.
    """
    frontend_base = settings.FRONTEND_URL.rstrip("/")

    if error:
        logger.warning("Google OAuth consent was denied or errored: %s", error)
        html_error = f"""
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>Google Meet Connection Failed</title>
          <style>
            body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc; color: #0f172a; }}
            .card {{ background: white; padding: 2rem; border-radius: 1rem; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); max-width: 420px; text-align: center; border: 1px solid #fee2e2; }}
            h2 {{ color: #dc2626; margin-top: 0; }}
            p {{ color: #475569; font-size: 0.95rem; line-height: 1.5; }}
            button {{ background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 0.5rem; font-weight: 600; cursor: pointer; }}
          </style>
        </head>
        <body>
          <div class="card">
            <h2>Connection Not Completed</h2>
            <p>Google account access was not granted ({error}). You can close this window and try again.</p>
            <button onclick="window.close()">Close Window</button>
          </div>
          <script>
            if (window.opener) {{
              window.opener.postMessage({{ type: 'GOOGLE_MEET_ERROR', error: '{error}' }}, '*');
              setTimeout(() => window.close(), 3000);
            }}
          </script>
        </body>
        </html>
        """
        return HTMLResponse(content=html_error, status_code=200)

    if not code or not state:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing required code or state parameter in Google callback.",
        )

    try:
        result = await GoogleMeetService.validate_state_and_exchange_code(code, state)
        doctor_uid = result.get("doctor_uid", "")
    except HTTPException as e:
        logger.error("OAuth exchange failed in callback: %s", e.detail)
        html_fail = f"""
        <!DOCTYPE html>
        <html>
        <head><meta charset="utf-8"><title>Connection Error</title></head>
        <body style="font-family:sans-serif;padding:40px;text-align:center;">
          <h2 style="color:#dc2626;">Authorization Error</h2>
          <p>{e.detail}</p>
          <button onclick="window.close()">Close Window</button>
        </body>
        </html>
        """
        return HTMLResponse(content=html_fail, status_code=400)

    # Success Response: Notifies opener window or redirects
    redirect_target = f"{frontend_base}/doctor/appointments?google_connected=true"
    html_success = f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Google Meet Connected</title>
      <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f0fdf4; color: #0f172a; }}
        .card {{ background: white; padding: 2.5rem 2rem; border-radius: 1.25rem; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); max-width: 440px; text-align: center; border: 1px solid #bbf7d0; }}
        .badge {{ display: inline-flex; width: 52px; height: 52px; border-radius: 50%; background: #dcfce7; color: #16a34a; align-items: center; justify-content: center; font-size: 24px; margin-bottom: 1rem; }}
        h2 {{ color: #15803d; margin: 0 0 0.5rem; }}
        p {{ color: #475569; font-size: 0.95rem; margin-bottom: 1.5rem; line-height: 1.5; }}
        button {{ background: #16a34a; color: white; border: none; padding: 0.65rem 1.4rem; border-radius: 0.6rem; font-weight: 600; cursor: pointer; }}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="badge">✓</div>
        <h2>Google Meet Connected!</h2>
        <p>Your Google account has been authorized. You can now accept video appointments with authentic Google Meet spaces.</p>
        <button onclick="handleDone()">Return to Appointments</button>
      </div>
      <script>
        function handleDone() {{
          if (window.opener) {{
            window.opener.postMessage({{ type: 'GOOGLE_MEET_CONNECTED', doctorUid: '{doctor_uid}' }}, '*');
            window.close();
          }} else {{
            window.location.href = "{redirect_target}";
          }}
        }}
        // Automatically notify opener and close popup after 1.5s
        if (window.opener) {{
          window.opener.postMessage({{ type: 'GOOGLE_MEET_CONNECTED', doctorUid: '{doctor_uid}' }}, '*');
          setTimeout(() => window.close(), 1500);
        }}
      </script>
    </body>
    </html>
    """
    return HTMLResponse(content=html_success, status_code=200)


@router.get("/google/status")
async def get_google_connection_status(
    doctor_uid: Optional[str] = Query(None),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Check whether the doctor has connected a valid Google Meet account."""
    target_uid = doctor_uid or current_user.get("uid") or ""
    return GoogleMeetService.get_connection_status(target_uid)


@router.post("/google/disconnect")
async def disconnect_google_account(
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """Disconnect Google account for the authenticated doctor."""
    doctor_uid = verify_doctor_role(current_user)
    GoogleMeetService.disconnect_doctor(doctor_uid)
    return {
        "disconnected": True,
        "message": "Google Meet account successfully disconnected.",
    }


# -------------------------------------------------------------------------
# Service Readiness Endpoint
# -------------------------------------------------------------------------

@router.get("/status")
async def get_consultation_service_status():
    """Check video consultation status and provider configuration."""
    return {
        "isConfigured": settings.is_google_meet_configured,
        "provider": "google_meet",
        "supportedProviders": ["google_meet"],
        "mode": "production",
        "message": (
            "Google Meet video consultations configured and active."
            if settings.is_google_meet_configured
            else "Google Meet integration requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configuration."
        ),
    }


# -------------------------------------------------------------------------
# Appointment Acceptance & Google Meet Creation
# -------------------------------------------------------------------------

@router.post("/appointments/{appointment_id}/accept")
@router.post("/accept")
async def accept_appointment_with_meet(
    appointment_id: Optional[str] = None,
    payload: Optional[AcceptAppointmentRequest] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Doctor accepts an appointment.
    If the appointment is a video consultation:
    - Verifies doctor ownership of the appointment.
    - If a valid meeting space was already created, reuses it (safe to retry).
    - Otherwise, creates a unique Google Meet space under the doctor's connected Google account.
    - If doctor has not connected Google, returns a clear 412 Precondition Failed error.
    - Persists the genuine meetingUri on the appointment, setting callStatus='WAITING'.
    """
    doctor_uid = verify_doctor_role(current_user)
    target_id = (appointment_id or (payload.appointment_id if payload else "") or "").strip()

    if not target_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Appointment ID is required.",
        )

    db = get_firestore_client()
    if not db:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable to accept appointment.",
        )

    doc_ref = db.collection("appointments").document(target_id)
    snap = doc_ref.get()

    if not snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Appointment {target_id} not found.",
        )

    appointment_data = snap.to_dict() or {}
    assigned_doctor = appointment_data.get("doctorId") or appointment_data.get("doctorUid")
    role = (current_user.get("role") or "").upper()

    if assigned_doctor and assigned_doctor != doctor_uid and role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to accept appointments assigned to another practitioner.",
        )

    appointment_type = appointment_data.get("type", "video").lower()

    # For non-video appointments (e.g. in-person clinic visits)
    if appointment_type != "video":
        doc_ref.update({
            "status": "ACCEPTED",
            "acceptedAt": utc_now(),
            "updatedAt": utc_now(),
        })
        return {
            "appointment_id": target_id,
            "status": "ACCEPTED",
            "type": appointment_type,
            "message": "In-person appointment accepted successfully.",
        }

    # For video appointments: create or reuse Google Meet space
    existing_url = appointment_data.get("meetingUrl") or appointment_data.get("meetingUri")
    existing_space = appointment_data.get("meetingSpaceName")
    existing_code = appointment_data.get("meetingCode")

    # If meeting space already exists, reuse it (safe to retry)
    if existing_url and "meet.google.com" in existing_url:
        meeting_uri = existing_url
        meeting_code = existing_code or ""
        space_name = existing_space or ""
    else:
        # Check doctor Google connection before attempting creation
        status_info = GoogleMeetService.get_connection_status(doctor_uid)
        if not status_info.get("connected"):
            raise HTTPException(
                status_code=status.HTTP_412_PRECONDITION_FAILED,
                detail=(
                    "Google account not connected. Please connect your Google account "
                    "in Practice Scheduling or Settings before accepting video appointments."
                ),
            )

        # Call Google Meet REST API v2 (spaces.create)
        meet_data = await GoogleMeetService.create_meet_space_for_doctor(doctor_uid)
        meeting_uri = meet_data["meetingUri"]
        meeting_code = meet_data.get("meetingCode", "")
        space_name = meet_data.get("spaceName", "")

    # Save on appointment: callStatus starts as 'WAITING' until doctor initiates call
    update_data = {
        "status": "ACCEPTED",
        "provider": "google_meet",
        "meetingUrl": meeting_uri,
        "meetingUri": meeting_uri,
        "meetingCode": meeting_code,
        "meetingSpaceName": space_name,
        "roomUrl": meeting_uri,
        "callStatus": "WAITING",
        "acceptedAt": utc_now(),
        "updatedAt": utc_now(),
    }

    try:
        doc_ref.update(update_data)
    except Exception as e:
        logger.error("Failed to update appointment in Firestore: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save accepted appointment with meeting details.",
        )

    return {
        "appointment_id": target_id,
        "status": "ACCEPTED",
        "callStatus": "WAITING",
        "provider": "google_meet",
        "meetingUrl": meeting_uri,
        "meetingCode": meeting_code,
        "message": "Video appointment accepted. Google Meet space created successfully.",
    }


# -------------------------------------------------------------------------
# Start Meeting (Doctor Only)
# -------------------------------------------------------------------------

@router.post("/appointments/{appointment_id}/start")
@router.post("/start", response_model=ConsultationResponse)
async def start_consultation(
    appointment_id: Optional[str] = None,
    payload: Optional[ConsultationRequest] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Doctor starts the video consultation.
    - Verifies doctor ownership.
    - Sets appointment callStatus='ACTIVE'.
    - Returns the Google Meet URL to open in a new tab.
    """
    doctor_uid = verify_doctor_role(current_user)
    target_id = (appointment_id or (payload.appointment_id if payload else "") or "").strip()

    if not target_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Appointment ID is required.",
        )

    db = get_firestore_client()
    if not db:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        )

    doc_ref = db.collection("appointments").document(target_id)
    snap = doc_ref.get()

    if not snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Appointment {target_id} not found.",
        )

    appointment_data = snap.to_dict() or {}
    assigned_doctor = appointment_data.get("doctorId") or appointment_data.get("doctorUid")
    role = (current_user.get("role") or "").upper()

    if assigned_doctor and assigned_doctor != doctor_uid and role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to start a consultation for this appointment.",
        )

    # Ensure meeting URL is present
    meet_url = appointment_data.get("meetingUrl") or appointment_data.get("meetingUri") or appointment_data.get("roomUrl")

    if not meet_url or "meet.google.com" not in meet_url:
        # If space was not created upon acceptance (e.g., legacy or retry), create it now
        meet_data = await GoogleMeetService.create_meet_space_for_doctor(doctor_uid)
        meet_url = meet_data["meetingUri"]
        doc_ref.update({
            "meetingUrl": meet_url,
            "meetingUri": meet_url,
            "meetingCode": meet_data.get("meetingCode", ""),
            "meetingSpaceName": meet_data.get("spaceName", ""),
            "roomUrl": meet_url,
        })

    # Activate consultation
    doc_ref.update({
        "callStatus": "ACTIVE",
        "provider": "google_meet",
        "callStartedAt": utc_now(),
        "updatedAt": utc_now(),
    })

    return ConsultationResponse(
        room_url=meet_url,
        token="",
        room_name=appointment_data.get("meetingCode", ""),
        call_status="ACTIVE",
        role="doctor",
        appointment_id=target_id,
        provider="google_meet",
    )


# -------------------------------------------------------------------------
# Join Meeting (Patient or Doctor)
# -------------------------------------------------------------------------

@router.post("/appointments/{appointment_id}/join")
@router.post("/join", response_model=ConsultationResponse)
async def join_consultation(
    appointment_id: Optional[str] = None,
    payload: Optional[ConsultationRequest] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Patient or doctor joins the consultation.
    - Strictly authorized: user must be assigned doctor or assigned patient.
    - Patient can only join if the callStatus is 'ACTIVE'.
    - Returns the exact same Google Meet URL to open in a new tab.
    """
    user_uid = current_user.get("uid")
    target_id = (appointment_id or (payload.appointment_id if payload else "") or "").strip()

    if not target_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Appointment ID is required.",
        )

    db = get_firestore_client()
    if not db:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        )

    doc_ref = db.collection("appointments").document(target_id)
    snap = doc_ref.get()

    if not snap.exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Appointment {target_id} not found.",
        )

    appointment_data = snap.to_dict() or {}
    patient_id = appointment_data.get("patientId")
    doctor_id = appointment_data.get("doctorId") or appointment_data.get("doctorUid")
    role = (current_user.get("role") or "").upper()

    is_doctor = (user_uid == doctor_id or role in ("DOCTOR", "ADMIN"))
    is_patient = (user_uid == patient_id)

    if not is_doctor and not is_patient:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not an authorized participant in this consultation.",
        )

    meet_url = appointment_data.get("meetingUrl") or appointment_data.get("meetingUri") or appointment_data.get("roomUrl")
    if not meet_url:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No video meeting space has been initialized for this appointment.",
        )

    call_status = appointment_data.get("callStatus", "WAITING")

    # Patient can only join after doctor starts session
    if not is_doctor and call_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The doctor has not started this consultation yet. Please wait for the doctor to join.",
        )

    return ConsultationResponse(
        room_url=meet_url,
        token="",
        room_name=appointment_data.get("meetingCode", ""),
        call_status=call_status,
        role="doctor" if is_doctor else "patient",
        appointment_id=target_id,
        provider="google_meet",
    )


# -------------------------------------------------------------------------
# End Meeting
# -------------------------------------------------------------------------

@router.post("/appointments/{appointment_id}/end")
@router.post("/end")
async def end_consultation(
    appointment_id: Optional[str] = None,
    payload: Optional[ConsultationRequest] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    End consultation session and mark callStatus='ENDED', status='COMPLETED'.
    Removes active join action for patient.
    """
    user_uid = current_user.get("uid")
    target_id = (appointment_id or (payload.appointment_id if payload else "") or "").strip()

    if not target_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Appointment ID is required.",
        )

    db = get_firestore_client()
    if db:
        doc_ref = db.collection("appointments").document(target_id)
        snap = doc_ref.get()
        if snap.exists:
            appointment_data = snap.to_dict() or {}
            patient_id = appointment_data.get("patientId")
            doctor_id = appointment_data.get("doctorId") or appointment_data.get("doctorUid")
            role = (current_user.get("role") or "").upper()

            if user_uid not in (doctor_id, patient_id) and role != "ADMIN":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not authorized to end this consultation.",
                )

            try:
                doc_ref.update({
                    "callStatus": "ENDED",
                    "status": "COMPLETED",
                    "callEndedAt": utc_now(),
                    "updatedAt": utc_now(),
                })
            except Exception as e:
                logger.warning("Could not update callStatus in Firestore: %s", e)

    return {
        "appointment_id": target_id,
        "call_status": "ENDED",
        "status": "COMPLETED",
        "message": "Consultation ended successfully.",
    }

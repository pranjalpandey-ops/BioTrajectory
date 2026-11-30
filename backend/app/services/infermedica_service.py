"""
BioTrajectory Infermedica Clinical Triage Integration Service
Provides backend-only, secure integration with the Infermedica API v3
(https://api.infermedica.com/v3) for evidence-based clinical triage.

Compliance & Reliability Guidelines:
- Backend-only execution: Infermedica credentials never reach the browser.
- Data minimization: Only passes age, sex, and the symptom phrase; never sends
  user identity, email, names, or addresses.
- Clear unconfigured notice: Transparently returns an unconfigured status notice
  when credentials are missing. STRICTLY does not imitate or fake triage output.
- Documented v3 triage flow: parse -> triage -> structured recommendations.
"""

import logging
from typing import Dict, Any, List, Optional
import httpx

from app.core.config import settings
from app.utils.helpers import sanitize_error_message

logger = logging.getLogger("biotrajectory.infermedica")


class InfermedicaService:
    """Encapsulates official Infermedica API v3 parse and triage workflows."""

    UNCONFIGURED_NOTICE = (
        "Infermedica clinical triage service is unconfigured in the backend environment. "
        "Set `INFERMEDICA_APP_ID` and `INFERMEDICA_APP_KEY` in `backend/.env` to connect "
        "to the clinical symptom triage engine. No simulated triage output is generated."
    )

    def __init__(self):
        self._api_url = settings.INFERMEDICA_API_URL
        self._app_id = settings.INFERMEDICA_APP_ID
        self._app_key = settings.INFERMEDICA_APP_KEY
        self._model = settings.INFERMEDICA_MODEL
        self._timeout = settings.INFERMEDICA_TIMEOUT_SECONDS

    @property
    def is_configured(self) -> bool:
        """Verify whether valid non-placeholder Infermedica credentials are set."""
        return settings.is_infermedica_configured

    def get_service_status(self) -> Dict[str, Any]:
        """Return clear service status without exposing credentials."""
        if not self.is_configured:
            return {
                "configured": False,
                "status": "unconfigured",
                "notice": self.UNCONFIGURED_NOTICE
            }
        return {
            "configured": True,
            "status": "configured",
            "model": self._model,
            "api_endpoint": self._api_url
        }

    async def triage_symptoms(
        self,
        symptom_text: str,
        age: int = 30,
        sex: str = "male"
    ) -> Dict[str, Any]:
        """
        Execute official Infermedica parse and triage flow.

        Returns:
            Dict containing triage level, label, description, and status.
            When unconfigured, returns transparent notice without faking results.
        """
        if not self.is_configured:
            logger.info("Infermedica called but unconfigured; returning explicit unconfigured status.")
            return {
                "configured": False,
                "status": "unconfigured",
                "triage_level": None,
                "notice": self.UNCONFIGURED_NOTICE,
                "evidence_count": 0
            }

        clean_text = str(symptom_text or "").strip()
        if not clean_text:
            return {
                "configured": True,
                "status": "empty_input",
                "triage_level": None,
                "notice": "Please describe your symptoms to receive a triage evaluation.",
                "evidence_count": 0
            }

        headers = {
            "App-Id": settings.INFERMEDICA_APP_ID,
            "App-Key": settings.INFERMEDICA_APP_KEY,
            "Model": self._model,
            "Content-Type": "application/json"
        }

        # Step 1: Parse symptoms from free text (data minimization: only age, sex, text)
        parse_payload = {
            "text": clean_text,
            "age": {"value": max(1, min(120, int(age)))},
            "sex": sex.lower() if sex.lower() in {"male", "female"} else "male"
        }

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                parse_resp = await client.post(
                    f"{self._api_url}/parse",
                    json=parse_payload,
                    headers=headers
                )

                if parse_resp.status_code != 200:
                    safe_err = sanitize_error_message(f"Infermedica /parse HTTP {parse_resp.status_code}")
                    logger.warning(safe_err)
                    return {
                        "configured": True,
                        "status": "api_error",
                        "triage_level": None,
                        "notice": f"Infermedica service returned HTTP {parse_resp.status_code}.",
                        "evidence_count": 0
                    }

                parse_data = parse_resp.json()
                mentions = parse_data.get("mentions", [])

                if not mentions:
                    return {
                        "configured": True,
                        "status": "no_symptoms_detected",
                        "triage_level": None,
                        "notice": "No recognized symptoms were identified in the phrase.",
                        "evidence_count": 0
                    }

                # Step 2: Build evidence list for triage
                evidence = [
                    {"id": m["id"], "choice_id": m.get("choice_id", "present")}
                    for m in mentions if "id" in m
                ]

                triage_payload = {
                    "age": {"value": max(1, min(120, int(age)))},
                    "sex": sex.lower() if sex.lower() in {"male", "female"} else "male",
                    "evidence": evidence
                }

                triage_resp = await client.post(
                    f"{self._api_url}/triage",
                    json=triage_payload,
                    headers=headers
                )

                if triage_resp.status_code != 200:
                    logger.warning(f"Infermedica /triage returned HTTP {triage_resp.status_code}")
                    return {
                        "configured": True,
                        "status": "triage_error",
                        "triage_level": None,
                        "notice": f"Infermedica triage endpoint returned HTTP {triage_resp.status_code}.",
                        "evidence_count": len(evidence)
                    }

                triage_data = triage_resp.json()

                return {
                    "configured": True,
                    "status": "success",
                    "triage_level": triage_data.get("triage_level"),
                    "label": triage_data.get("label"),
                    "description": triage_data.get("description"),
                    "serious_symptoms": triage_data.get("serious", []),
                    "evidence_count": len(evidence)
                }

        except httpx.TimeoutException:
            logger.warning("Infermedica API request timed out.")
            return {
                "configured": True,
                "status": "timeout",
                "triage_level": None,
                "notice": "Infermedica triage service timed out. Please try again.",
                "evidence_count": 0
            }
        except Exception as e:
            safe_err = sanitize_error_message(str(e))
            logger.error(f"Infermedica call error: {type(e).__name__}: {safe_err}")
            return {
                "configured": True,
                "status": "error",
                "triage_level": None,
                "notice": "An unexpected error occurred contacting the triage service.",
                "evidence_count": 0
            }


infermedica_service = InfermedicaService()

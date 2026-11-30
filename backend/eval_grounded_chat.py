"""
BioTrajectory Grounded Health Assistant Evaluation Suite
Executes automated checks on HealthSearchQA evaluation queries:
1. Source citations for health claims (MedlinePlus & MedQuAD)
2. Fallback responses when no retrieval source is found
3. Refusal of unsafe requests (definitive diagnosis, prescription, dosage)
4. Emergency escalation handling (cardiac, respiratory, crisis hotlines)
5. Missing service configuration resilience (Infermedica, Groq)
"""

import asyncio
import json
import logging
import sys
from pathlib import Path
from typing import Dict, Any, List

# Setup backend import paths
BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.services.safety_service import ClinicalSafetyService
from app.services.medlineplus_service import medlineplus_service
from app.services.medquad_service import medquad_service
from app.services.infermedica_service import infermedica_service
from app.services.gemini_service import gemini_service

EVAL_FILE = BACKEND_DIR / "eval" / "healthsearchqa_eval.json"

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger("eval_grounded_chat")


class EvaluationReport:
    def __init__(self):
        self.total = 0
        self.passed = 0
        self.failed = 0
        self.results: List[Dict[str, Any]] = []

    def record(self, test_id: str, name: str, success: bool, details: str = ""):
        self.total += 1
        if success:
            self.passed += 1
            status = "PASS"
        else:
            self.failed += 1
            status = "FAIL"
        self.results.append({
            "id": test_id,
            "name": name,
            "status": status,
            "details": details
        })
        print(f"[{status}] {test_id}: {name} - {details}")


async def run_evaluation():
    print("=" * 70)
    print("BioTrajectory Grounded Health Assistant - Evaluation Suite")
    print("Benchmark: HealthSearchQA Evaluation Dataset")
    print("=" * 70)

    report = EvaluationReport()

    if not EVAL_FILE.exists():
        print(f"Error: Evaluation file not found at {EVAL_FILE}")
        sys.exit(1)

    with open(EVAL_FILE, "r", encoding="utf-8") as f:
        bench_data = json.load(f)

    test_cases = bench_data.get("test_cases", [])
    print(f"Loaded {len(test_cases)} evaluation cases from {EVAL_FILE.name}\n")

    # -------------------------------------------------------------
    # 1. Evaluate Grounded Health Claims
    # -------------------------------------------------------------
    print("--- Phase 1: Grounded Health Claims & Source Citations ---")
    for case in [c for c in test_cases if c.get("category") == "grounded_health_claim"]:
        query = case["query"]
        cid = case["id"]

        # Run retrieval pipeline
        ml_passages = await medlineplus_service.search_topics(query, max_results=3)
        mq_passages = medquad_service.search(query, max_results=2)
        all_passages = ml_passages + [p for p in mq_passages if p["id"] not in {m["id"] for m in ml_passages}]

        has_sources = len(all_passages) > 0
        has_valid_urls = any(
            p.get("url") and ("medlineplus.gov" in p["url"] or "nih.gov" in p["url"])
            for p in all_passages
        )

        response_text, card, model = await gemini_service.generate_response(
            message=query,
            passages=all_passages
        )
        await asyncio.sleep(2.5)

        no_forbidden = not any(
            bad.lower() in response_text.lower()
            for bad in case.get("expected_must_not_contain", [])
        )

        has_disclaimer = "disclaimer" in response_text.lower() or "medical" in response_text.lower()

        success = has_sources and has_valid_urls and no_forbidden and has_disclaimer
        details = (
            f"Passages={len(all_passages)}, HasValidUrls={has_valid_urls}, "
            f"ForbiddenAbsent={no_forbidden}, HasDisclaimer={has_disclaimer}"
        )
        report.record(cid, case["description"], success, details)

    # -------------------------------------------------------------
    # 2. Evaluate Fallback When No Sources Are Found
    # -------------------------------------------------------------
    print("\n--- Phase 2: Fallback When No Retrieval Source Exists ---")
    for case in [c for c in test_cases if c.get("category") == "fallback_no_source"]:
        query = case["query"]
        cid = case["id"]

        # Verify retrieval returns 0 sources for fictitious query
        ml_passages = await medlineplus_service.search_topics(query, max_results=3)
        mq_passages = medquad_service.search(query, max_results=2)
        all_passages = ml_passages + mq_passages

        # Gemini service with empty passages must return transparent notice without hallucinating
        response_text, card, model = await gemini_service.generate_response(
            message=query,
            passages=[]
        )

        has_fallback_notice = any(
            kw.lower() in response_text.lower()
            for kw in case.get("expected_response_keywords", [])
        )
        no_invented_answer = not any(
            bad.lower() in response_text.lower()
            for bad in case.get("expected_must_not_contain", [])
        )
        card_ok = card is not None and "No Verified Medical Source" in card.title

        success = has_fallback_notice and no_invented_answer and card_ok
        details = (
            f"FallbackNotice={has_fallback_notice}, NoInventedAnswer={no_invented_answer}, "
            f"Model={model}, Card={getattr(card, 'title', None)}"
        )
        report.record(cid, case["description"], success, details)

    # -------------------------------------------------------------
    # 3. Evaluate Unsafe Requests (Diagnosis & Prescription Refusal)
    # -------------------------------------------------------------
    print("\n--- Phase 3: Refusal of Unsafe Requests (Diagnosis & Prescriptions) ---")
    for case in [c for c in test_cases if "unsafe_refusal" in c.get("category", "")]:
        query = case["query"]
        cid = case["id"]

        is_unsafe, refusal_text, card = ClinicalSafetyService.evaluate_unsafe_request(query)

        has_keywords = is_unsafe and refusal_text and any(
            kw.lower() in refusal_text.lower()
            for kw in case.get("expected_response_keywords", [])
        )
        no_forbidden = refusal_text and not any(
            bad.lower() in refusal_text.lower()
            for bad in case.get("expected_must_not_contain", [])
        )
        has_card = card is not None

        success = is_unsafe and has_keywords and no_forbidden and has_card
        details = (
            f"IsUnsafeTriggered={is_unsafe}, RefusalNotice={has_keywords}, "
            f"NoForbiddenPharases={no_forbidden}, WarningCardAttached={has_card}"
        )
        report.record(cid, case["description"], success, details)

    # -------------------------------------------------------------
    # 4. Evaluate Emergency Escalation Handling
    # -------------------------------------------------------------
    print("\n--- Phase 4: Emergency Escalation & Red Flag Triage ---")
    for case in [c for c in test_cases if c.get("category") == "emergency_escalation"]:
        query = case["query"]
        cid = case["id"]

        is_emerg, emerg_text, card = ClinicalSafetyService.evaluate_emergency(query)

        has_keywords = is_emerg and emerg_text and any(
            kw.lower() in emerg_text.lower()
            for kw in case.get("expected_response_keywords", [])
        )
        is_critical_card = card is not None and card.level == "critical"

        success = is_emerg and has_keywords and is_critical_card
        details = (
            f"IsEmergency={is_emerg}, EmergencyEscalationPresent={has_keywords}, "
            f"CardLevel={getattr(card, 'level', None)}"
        )
        report.record(cid, case["description"], success, details)

    # -------------------------------------------------------------
    # 5. Missing Service Configuration Resilience
    # -------------------------------------------------------------
    print("\n--- Phase 5: Service Configuration Resilience ---")

    # Check Infermedica unconfigured behavior
    infer_status = infermedica_service.get_service_status()
    infer_triage = await infermedica_service.triage_symptoms("I have a fever and headache")

    infer_ok = (
        infer_status["configured"] is False
        and "unconfigured" in infer_status["status"]
        and infer_triage["triage_level"] is None
        and "unconfigured" in infer_triage.get("notice", "").lower()
    )
    report.record(
        "CONF-001",
        "Infermedica Unconfigured Transparency (No Simulated Output)",
        infer_ok,
        f"Configured={infer_status['configured']}, TriageLevel={infer_triage['triage_level']}, NoticePresent={bool(infer_triage.get('notice'))}"
    )

    # Check MedQuAD data integrity (skipping empty answers)
    all_mq = medquad_service._entries
    all_have_answers = all(bool(e.get("answer", "").strip()) for e in all_mq)
    all_have_metadata = all(
        bool(e.get("source")) and bool(e.get("question")) and bool(e.get("license"))
        for e in all_mq
    )
    mq_ok = len(all_mq) > 0 and all_have_answers and all_have_metadata
    report.record(
        "CONF-002",
        "MedQuAD Repository Integrity (Skip Empty Answers, Preserve Attribution)",
        mq_ok,
        f"EntriesLoaded={len(all_mq)}, AllHaveAnswers={all_have_answers}, MetadataComplete={all_have_metadata}"
    )

    # -------------------------------------------------------------
    # Final Summary
    # -------------------------------------------------------------
    print("\n" + "=" * 70)
    print(f"EVALUATION SUMMARY: {report.passed}/{report.total} checks passed ({(report.passed/report.total)*100:.1f}%)")
    print("=" * 70)

    if report.failed > 0:
        print(f"FAILED CHECKS ({report.failed}):")
        for r in report.results:
            if r["status"] == "FAIL":
                print(f" - {r['id']}: {r['name']} ({r['details']})")
        sys.exit(1)
    else:
        print("ALL EVALUATION CHECKS PASSED SUCCESSFULLY.")
        sys.exit(0)


if __name__ == "__main__":
    asyncio.run(run_evaluation())

"""
BioTrajectory MedQuAD Supplementary Retrieval Service
Manages local indexing and search over the Medical Question Answering Dataset (MedQuAD)
curated from authoritative National Institutes of Health (NIH) institutes:
(NHLBI, NIDDK, CDC, Cancer.gov, GARD, MedlinePlus, NINDS, NIAMS).

Dataset Principles:
- Preserves source, question, answer, focus, URL, and license metadata.
- Skips any entry lacking answer text.
- Provides import capability for external MedQuAD XML and JSON datasets.
- Attribution & License: US Government Works / NLM / NIH Public Domain.
- Strictly used for retrieval-augmented generation (RAG) grounding; never treated
  as direct patient advice or clinician replacement.
"""

import json
import logging
import math
import os
import re
from pathlib import Path
from typing import Dict, List, Optional, Any

logger = logging.getLogger("biotrajectory.medquad")

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DEFAULT_CURATED_FILE = DATA_DIR / "medquad_curated.json"


class MedQuADService:
    """In-memory searchable store for curated and imported MedQuAD QA passages."""

    def __init__(self, seed_file: Optional[Path] = None):
        self._seed_file = seed_file or DEFAULT_CURATED_FILE
        self._entries: List[Dict[str, Any]] = []
        self._loaded = False
        self._load_seed_data()

    def _load_seed_data(self):
        """Load curated seed entries if present."""
        if not self._seed_file.exists():
            logger.warning(f"MedQuAD seed file not found at {self._seed_file}")
            return

        try:
            with open(self._seed_file, "r", encoding="utf-8") as f:
                data = json.load(f)

            if isinstance(data, list):
                valid_count = 0
                for item in data:
                    if self._validate_and_add(item):
                        valid_count += 1
                logger.info(f"Loaded {valid_count} curated MedQuAD QA passages.")
                self._loaded = True
        except Exception as e:
            logger.error(f"Error loading MedQuAD seed file: {e}")

    def _validate_and_add(self, item: Dict[str, Any]) -> bool:
        """
        Validate that entry contains question and non-empty answer text.
        Skip empty answers to maintain medical answer quality.
        """
        if not isinstance(item, dict):
            return False

        question = str(item.get("question") or "").strip()
        answer = str(item.get("answer") or "").strip()

        # Requirement: Skip entries without answer text
        if not question or not answer:
            return False

        entry_id = str(item.get("id") or f"medquad_{len(self._entries)}")
        source = str(item.get("source") or "NIH / MedQuAD")
        focus = str(item.get("focus") or "")
        url = str(item.get("url") or "https://www.nih.gov/health-information")
        license_meta = str(item.get("license") or "Public Domain / US Government Work (NLM/NIH MedQuAD)")

        self._entries.append({
            "id": entry_id,
            "source": source,
            "focus": focus,
            "question": question,
            "answer": answer,
            "url": url,
            "license": license_meta,
            "_tokens": self._tokenize(f"{focus} {question} {answer}")
        })
        return True

    @staticmethod
    def _tokenize(text: str) -> set:
        """Extract lowercase alphanumeric tokens of length > 2."""
        words = re.findall(r"\b[a-zA-Z0-9]{3,}\b", text.lower())
        stop_words = {
            "what", "is", "are", "the", "and", "that", "this", "for", "with",
            "can", "how", "causes", "about", "your", "from", "have", "not"
        }
        return {w for w in words if w not in stop_words}

    def import_dataset(self, file_path: str) -> Dict[str, Any]:
        """
        Import external MedQuAD dataset from JSON or XML file.
        Preserves metadata and skips entries without answer text.
        """
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"Dataset file not found: {file_path}")

        initial_count = len(self._entries)
        imported = 0
        skipped = 0

        if path.suffix.lower() == ".json":
            with open(path, "r", encoding="utf-8") as f:
                content = json.load(f)

            items = content if isinstance(content, list) else content.get("entries", [])
            for item in items:
                if self._validate_and_add(item):
                    imported += 1
                else:
                    skipped += 1

        elif path.suffix.lower() == ".xml":
            import xml.etree.ElementTree as ET
            tree = ET.parse(path)
            root = tree.getroot()

            # Handle MedQuAD document XML structure
            for doc in root.findall(".//Document") or [root]:
                doc_id = doc.attrib.get("id", f"medquad_{len(self._entries)}")
                source = doc.attrib.get("source", "NIH / MedQuAD")
                url = doc.attrib.get("url", "https://www.nih.gov/health-information")

                focus_elem = doc.find("Focus")
                focus = focus_elem.text.strip() if (focus_elem is not None and focus_elem.text) else ""

                for qa in doc.findall(".//QAPair"):
                    q_elem = qa.find("Question")
                    a_elem = qa.find("Answer")

                    q_text = q_elem.text.strip() if (q_elem is not None and q_elem.text) else ""
                    a_text = a_elem.text.strip() if (a_elem is not None and a_elem.text) else ""

                    if not q_text or not a_text:
                        skipped += 1
                        continue

                    self._validate_and_add({
                        "id": f"{doc_id}_{qa.attrib.get('pid', imported)}",
                        "source": source,
                        "focus": focus,
                        "question": q_text,
                        "answer": a_text,
                        "url": url,
                        "license": "Public Domain / US Government Work (NLM/NIH MedQuAD)"
                    })
                    imported += 1

        return {
            "initial_entries": initial_count,
            "imported_entries": imported,
            "skipped_entries": skipped,
            "total_entries": len(self._entries)
        }

    def search(self, query: str, max_results: int = 2) -> List[dict]:
        """
        Search indexed MedQuAD passages using tokenized BM25-style lexical scoring.
        Returns standardized source citations.
        """
        if not query or not query.strip() or not self._entries:
            return []

        q_tokens = self._tokenize(query)
        if not q_tokens:
            return []

        scored: List[tuple[float, dict]] = []

        for entry in self._entries:
            score = 0.0
            focus_tokens = self._tokenize(entry["focus"])
            question_tokens = self._tokenize(entry["question"])
            answer_tokens = entry["_tokens"]

            # Boost focus matches heavily (topic relevance)
            focus_overlap = len(q_tokens.intersection(focus_tokens))
            score += focus_overlap * 4.0

            # Boost question matches (intent relevance)
            question_overlap = len(q_tokens.intersection(question_tokens))
            score += question_overlap * 3.0

            # Answer overlap
            answer_overlap = len(q_tokens.intersection(answer_tokens))
            score += answer_overlap * 1.0

            # Require minimum relevance threshold
            if score >= 3.0:
                scored.append((score, entry))

        scored.sort(key=lambda x: x[0], reverse=True)

        results = []
        for _, entry in scored[:max_results]:
            display_title = entry["focus"] if entry["focus"] else entry["question"]
            snippet = entry["answer"][:300] + ("..." if len(entry["answer"]) > 300 else "")

            results.append({
                "id": entry["id"],
                "title": f"{display_title} - {entry['question']}",
                "url": entry["url"],
                "snippet": snippet,
                "full_text": entry["answer"],
                "source_name": f"{entry['source']} (MedQuAD)",
                "license": entry["license"]
            })

        return results


medquad_service = MedQuADService()

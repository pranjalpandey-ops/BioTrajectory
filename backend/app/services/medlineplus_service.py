"""
BioTrajectory MedlinePlus Service
Integrates with the official National Library of Medicine (NLM) MedlinePlus Web Service
(https://wsearch.nlm.nih.gov/ws/query) for current consumer health topics.

Compliance & Ethics:
- Respects NLM request limits (max 3 req/sec, connection throttling, TTL caching).
- Preserves official source links, titles, and snippets.
- Displays clear source attribution to MedlinePlus / NLM / NIH.
- Explicitly states that neither MedlinePlus nor NIH endorses BioTrajectory.
"""

import asyncio
import html
import logging
import re
import time
import urllib.parse
from typing import Dict, List, Optional
import httpx

from app.core.config import settings

logger = logging.getLogger("biotrajectory.medlineplus")

# HTML tag removal regex
TAG_RE = re.compile(r"<[^>]+>")


def clean_html(text: Optional[str]) -> str:
    """Strip HTML tags and unescape entities."""
    if not text:
        return ""
    stripped = TAG_RE.sub(" ", text)
    unescaped = html.unescape(stripped)
    return re.sub(r"\s+", " ", unescaped).strip()


class MedlinePlusService:
    """Async client for NLM MedlinePlus Web Service with rate limiting and caching."""

    BASE_URL = "https://wsearch.nlm.nih.gov/ws/query"
    SOURCE_ATTRIBUTION = "MedlinePlus (National Library of Medicine, NIH)"
    DISCLAIMER_NOTICE = (
        "Content sourced from MedlinePlus, a service of the National Library of Medicine (NLM), "
        "National Institutes of Health (NIH). Neither MedlinePlus nor the NIH endorses BioTrajectory."
    )

    def __init__(self):
        # In-memory cache: {cache_key: (timestamp, results)}
        self._cache: Dict[str, tuple[float, List[dict]]] = {}
        self._cache_ttl = 3600  # 1 hour
        # Rate limit enforcement: max 3 requests per second
        self._rate_limit_lock = asyncio.Lock()
        self._last_request_time = 0.0
        self._min_request_interval = 0.35  # ~2.8 requests per second max
        self._user_agent = (
            "BioTrajectory-Health-Assistant/1.0 "
            "(+https://biotrajectory.local; contact: research@biotrajectory.local)"
        )

    async def _throttle(self):
        """Enforce request interval to stay safely under NLM 3 req/sec threshold."""
        async with self._rate_limit_lock:
            now = time.monotonic()
            elapsed = now - self._last_request_time
            if elapsed < self._min_request_interval:
                await asyncio.sleep(self._min_request_interval - elapsed)
            self._last_request_time = time.monotonic()

    def _normalize_query(self, query: str) -> str:
        """Extract key search concepts from user query for consumer health topic lookup."""
        clean = re.sub(r"[^\w\s]", " ", query.lower()).strip()
        stop_words = {
            "what", "is", "are", "causes", "cause", "symptoms", "symptom", "how",
            "to", "the", "a", "an", "and", "or", "in", "for", "with", "do", "does",
            "can", "i", "my", "tell", "me", "about", "explain", "please", "should"
        }
        words = [w for w in clean.split() if w not in stop_words and len(w) > 2]
        return " ".join(words) if words else clean

    async def search_topics(self, query: str, max_results: int = 3) -> List[dict]:
        """
        Query MedlinePlus Web Service for health topics matching query.

        Returns list of source passage dicts:
        [{
            "id": str,
            "title": str,
            "url": str,
            "snippet": str,
            "full_text": str,
            "source_name": str,
            "license": str
        }]
        """
        if not query or not query.strip():
            return []

        search_term = self._normalize_query(query)
        if not search_term:
            search_term = query.strip()

        cache_key = search_term.lower()
        now = time.time()

        if cache_key in self._cache:
            cached_time, cached_results = self._cache[cache_key]
            if now - cached_time < self._cache_ttl:
                return cached_results[:max_results]

        await self._throttle()

        params = {
            "db": "healthTopics",
            "term": search_term,
            "retmax": str(max_results)
        }

        try:
            async with httpx.AsyncClient(
                timeout=getattr(settings, "MEDLINEPLUS_TIMEOUT_SECONDS", 8.0),
                headers={"User-Agent": self._user_agent}
            ) as client:
                response = await client.get(self.BASE_URL, params=params)

                if response.status_code != 200:
                    logger.warning(
                        f"MedlinePlus API returned HTTP {response.status_code} for search."
                    )
                    return []

                results = self._parse_xml(response.text)
                self._cache[cache_key] = (now, results)
                return results[:max_results]

        except httpx.TimeoutException:
            logger.warning("MedlinePlus API request timed out; continuing without live external topics.")
            return []
        except Exception as e:
            logger.warning(f"Error querying MedlinePlus API: {type(e).__name__}")
            return []

    def _parse_xml(self, xml_text: str) -> List[dict]:
        """Parse NLM XML search results into standardized source citations."""
        results = []
        try:
            import xml.etree.ElementTree as ET
            root = ET.fromstring(xml_text)

            for doc in root.findall(".//document"):
                url = doc.attrib.get("url", "").strip()
                if not url:
                    continue

                title = ""
                snippet = ""
                full_summary = ""

                for content in doc.findall("content"):
                    name = content.attrib.get("name", "")
                    text = content.text or ""

                    if name == "title" and not title:
                        title = clean_html(text)
                    elif name == "snippet" and not snippet:
                        snippet = clean_html(text)
                    elif name == "FullSummary" and not full_summary:
                        full_summary = clean_html(text)

                display_snippet = snippet or full_summary[:300]
                full_text = full_summary or snippet

                if not title:
                    title = "MedlinePlus Health Topic"

                # Generate clean unique ID
                url_slug = url.rstrip("/").split("/")[-1].replace(".html", "")
                item_id = f"medlineplus_{url_slug}" if url_slug else f"medlineplus_{len(results)}"

                results.append({
                    "id": item_id,
                    "title": title,
                    "url": url,
                    "snippet": display_snippet,
                    "full_text": full_text,
                    "source_name": self.SOURCE_ATTRIBUTION,
                    "license": "Public Domain / US Government Work (NLM/NIH)"
                })

        except Exception as e:
            logger.warning(f"Failed to parse MedlinePlus XML: {e}")

        return results


medlineplus_service = MedlinePlusService()

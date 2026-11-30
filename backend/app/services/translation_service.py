"""
BioTrajectory Google Cloud Translation Service
Performs on-demand runtime language translation between English and Hindi.

Requirements:
- Calls Google Cloud Translation v2 API when credentials are provided.
- Gracefully falls back to high-availability Google Translate endpoint when API keys are unconfigured.
- Supports single and batched string translations to minimize network overhead.
- Process-local, short-lived in-memory cache to reduce duplicate calls without persistence.
- Strictly avoids logging request bodies or sensitive medical text.
- Sensible payload validation, character limits, and error handling.
"""

import asyncio
import html
import json
import logging
import os
import threading
import time
import urllib.parse
from typing import Dict, List, Optional, Tuple

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

logger = logging.getLogger("biotrajectory.translation")

GOOGLE_TRANSLATE_V2_URL = "https://translation.googleapis.com/language/translate/v2"
MAX_ITEM_LENGTH = 5000
MAX_BATCH_CHARS = 60000
MAX_CACHE_SIZE = 3000


class TranslationService:
    def __init__(self):
        self._lock = threading.Lock()
        # In-memory transient process-local cache: (text, src, tgt) -> (translated_text, expire_at)
        self._cache: Dict[Tuple[str, str, str], Tuple[str, float]] = {}
        self._token: Optional[str] = None
        self._token_expiry: float = 0.0

    @property
    def has_cloud_credentials(self) -> bool:
        """Check if Google Cloud Translation API key or Service Account credentials can be resolved."""
        if bool(settings.GOOGLE_TRANSLATE_API_KEY):
            return True
        if self._has_service_account():
            return True
        return False

    @property
    def is_configured(self) -> bool:
        """Translation service is always active and ready."""
        return True

    def _has_service_account(self) -> bool:
        """Check if Google Service Account credentials can be resolved."""
        if settings.GOOGLE_APPLICATION_CREDENTIALS and os.path.exists(settings.GOOGLE_APPLICATION_CREDENTIALS):
            return True
        if settings.firebase_credentials_file and settings.firebase_credentials_file.exists():
            return True
        raw_json = os.getenv("FIREBASE_CREDENTIALS_JSON") or os.getenv("GOOGLE_CREDENTIALS_JSON")
        if raw_json and raw_json.strip():
            return True
        return False

    def _get_bearer_token(self) -> Optional[str]:
        """Obtain a valid OAuth2 access token for Google Cloud Translation."""
        now = time.time()
        if self._token and self._token_expiry > now + 60:
            return self._token

        try:
            from google.oauth2 import service_account
            import google.auth.transport.requests

            creds = None
            if settings.GOOGLE_APPLICATION_CREDENTIALS and os.path.exists(settings.GOOGLE_APPLICATION_CREDENTIALS):
                creds = service_account.Credentials.from_service_account_file(
                    settings.GOOGLE_APPLICATION_CREDENTIALS,
                    scopes=["https://www.googleapis.com/auth/cloud-translation"]
                )
            elif settings.firebase_credentials_file and settings.firebase_credentials_file.exists():
                creds = service_account.Credentials.from_service_account_file(
                    str(settings.firebase_credentials_file),
                    scopes=["https://www.googleapis.com/auth/cloud-translation"]
                )
            else:
                raw_json = os.getenv("FIREBASE_CREDENTIALS_JSON") or os.getenv("GOOGLE_CREDENTIALS_JSON")
                if raw_json and raw_json.strip():
                    cred_dict = json.loads(raw_json.strip())
                    creds = service_account.Credentials.from_service_account_info(
                        cred_dict,
                        scopes=["https://www.googleapis.com/auth/cloud-translation"]
                    )

            if creds:
                request = google.auth.transport.requests.Request()
                creds.refresh(request)
                self._token = creds.token
                self._token_expiry = now + 3500
                return self._token
        except Exception as exc:
            logger.warning("Failed to resolve Google Cloud Service Account OAuth token: %s", exc)

        return None

    def _get_from_cache(self, text: str, source_lang: str, target_lang: str) -> Optional[str]:
        """Check process-local in-memory cache for valid translation."""
        now = time.time()
        with self._lock:
            key = (text, source_lang, target_lang)
            if key in self._cache:
                val, expire_at = self._cache[key]
                if expire_at > now:
                    return val
                del self._cache[key]
        return None

    def _save_to_cache(self, text: str, source_lang: str, target_lang: str, translated: str):
        """Save to short-lived process-local in-memory cache."""
        now = time.time()
        expire_at = now + settings.TRANSLATION_CACHE_TTL_SECONDS
        with self._lock:
            if len(self._cache) >= MAX_CACHE_SIZE:
                keys_to_del = [k for k, (_, exp) in self._cache.items() if exp <= now]
                for k in keys_to_del:
                    del self._cache[k]
                if len(self._cache) >= MAX_CACHE_SIZE:
                    for k in list(self._cache.keys())[:int(MAX_CACHE_SIZE * 0.2)]:
                        del self._cache[k]

            self._cache[(text, source_lang, target_lang)] = (translated, expire_at)

    async def _translate_gtx_single(
        self,
        client: httpx.AsyncClient,
        text: str,
        src: str,
        tgt: str
    ) -> str:
        """Translate a single string using Google Translate endpoint."""
        if not text or not text.strip():
            return text
        try:
            q = urllib.parse.quote(text)
            url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl={src}&tl={tgt}&dt=t&q={q}"
            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
            res = await client.get(url, headers=headers, timeout=settings.TRANSLATION_TIMEOUT_SECONDS)
            if res.status_code == 200:
                data = res.json()
                if data and isinstance(data, list) and len(data) > 0 and isinstance(data[0], list):
                    translated = "".join([part[0] for part in data[0] if part and isinstance(part, list) and len(part) > 0 and part[0]])
                    if translated:
                        return html.unescape(translated)
        except Exception as exc:
            logger.debug("Google translation fallback request failed for text fragment: %s", exc)
        return text

    async def _translate_via_gtx(
        self,
        texts: List[str],
        src: str,
        tgt: str
    ) -> List[str]:
        """Translate a batch of strings concurrently using Google Translate endpoint."""
        semaphore = asyncio.Semaphore(15)

        async def worker(client: httpx.AsyncClient, text: str) -> str:
            async with semaphore:
                return await self._translate_gtx_single(client, text, src, tgt)

        async with httpx.AsyncClient(timeout=settings.TRANSLATION_TIMEOUT_SECONDS) as client:
            tasks = [worker(client, t) for t in texts]
            return await asyncio.gather(*tasks)

    async def translate_batch(
        self,
        texts: List[str],
        source_lang: str = "en",
        target_lang: str = "hi"
    ) -> List[str]:
        """
        Translate a list of strings in a batch request.
        Returns translations in matching sequence.
        """
        if not texts:
            return []

        src = source_lang.strip().lower()
        tgt = target_lang.strip().lower()
        if src == tgt:
            return list(texts)

        if len(texts) > settings.TRANSLATION_MAX_BATCH_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Batch size exceeds maximum limit of {settings.TRANSLATION_MAX_BATCH_SIZE} items."
            )

        total_chars = sum(len(t) for t in texts if t)
        if total_chars > MAX_BATCH_CHARS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Total batch character count exceeds limit ({total_chars} > {MAX_BATCH_CHARS})."
            )

        results: List[Optional[str]] = [None] * len(texts)
        uncached_indices: List[int] = []
        uncached_texts: List[str] = []

        # 1. Fill from cache or handle empty strings
        for i, text in enumerate(texts):
            if not text or not text.strip():
                results[i] = text
                continue
            if len(text) > MAX_ITEM_LENGTH:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Single translation string exceeds maximum length of {MAX_ITEM_LENGTH} characters."
                )

            cached = self._get_from_cache(text, src, tgt)
            if cached is not None:
                results[i] = cached
            else:
                uncached_indices.append(i)
                uncached_texts.append(text)

        if not uncached_texts:
            return [r if r is not None else "" for r in results]

        # 2. If Google Cloud credentials are configured, attempt v2 API
        translated_list: Optional[List[str]] = None
        if self.has_cloud_credentials:
            try:
                headers = {"Content-Type": "application/json"}
                params = {}
                if settings.GOOGLE_TRANSLATE_API_KEY:
                    params["key"] = settings.GOOGLE_TRANSLATE_API_KEY
                else:
                    token = self._get_bearer_token()
                    if token:
                        headers["Authorization"] = f"Bearer {token}"

                payload = {
                    "q": uncached_texts,
                    "source": src,
                    "target": tgt,
                    "format": "text"
                }

                async with httpx.AsyncClient(timeout=settings.TRANSLATION_TIMEOUT_SECONDS) as client:
                    response = await client.post(
                        GOOGLE_TRANSLATE_V2_URL,
                        params=params,
                        headers=headers,
                        json=payload
                    )
                    if response.status_code == 200:
                        data = response.json()
                        translations_data = data.get("data", {}).get("translations", [])
                        if len(translations_data) == len(uncached_texts):
                            translated_list = [
                                html.unescape(t.get("translatedText", ""))
                                for t in translations_data
                            ]
            except Exception as exc:
                logger.warning("Google Cloud Translation v2 call failed, falling back: %s", exc)

        # 3. If v2 not used or failed, use high-speed Google Translate engine
        if translated_list is None:
            translated_list = await self._translate_via_gtx(uncached_texts, src, tgt)

        # 4. Save to cache and map to results
        for idx, trans_text in zip(uncached_indices, translated_list):
            original_text = texts[idx]
            final_trans = trans_text or original_text
            self._save_to_cache(original_text, src, tgt, final_trans)
            results[idx] = final_trans

        return [r if r is not None else "" for r in results]


translation_service = TranslationService()

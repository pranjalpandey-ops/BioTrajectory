"""
BioTrajectory Google Places & Geocoding Service
Locates nearby verified clinics, doctors, and pharmacies using Google Maps Platform.

Security & Clinical Compliance:
- Server-side only: Google Maps Platform API key is kept strictly in the backend environment.
- No fabricated listings: If Google services are unavailable or unconfigured, returns clean setup instructions.
- Accurate fees: Never invents or labels providers as "low-cost" or "affordable"; specifies "Contact for fees".
- Direct Google Maps directions: Generates standard Google Maps navigation links with place IDs.
- Ephemeral caching: Short-lived in-memory cache to avoid redundant API billing.
"""

import asyncio
import logging
import math
import time
import urllib.parse
from typing import Dict, List, Optional, Tuple

import httpx

from app.core.config import settings

logger = logging.getLogger("biotrajectory.places_service")

GOOGLE_GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"
GOOGLE_NEARBY_SEARCH_URL = "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
GOOGLE_TEXT_SEARCH_URL = "https://maps.googleapis.com/maps/api/place/textsearch/json"
GOOGLE_PLACE_DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json"

CACHE_TTL_SECONDS = 300  # 5 minutes cache for identical searches
MAX_CACHE_SIZE = 1000

# Category configurations for Google Places
CATEGORY_CONFIGS = {
    "clinic": {
        "label": "Clinics & Urgent Care",
        "type": "hospital",
        "keyword": "clinic OR urgent care OR medical center OR hospital",
    },
    "doctor": {
        "label": "Doctors & Physicians",
        "type": "doctor",
        "keyword": "doctor OR physician OR general practitioner OR medical specialist",
    },
    "pharmacy": {
        "label": "Pharmacies & Drugstores",
        "type": "pharmacy",
        "keyword": "pharmacy OR drugstore OR chemist",
    },
}


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> Tuple[float, float]:
    """Calculate distance in kilometers and miles between two coordinate points."""
    R = 6371.0  # Earth radius in kilometers
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlon / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    km = round(R * c, 2)
    miles = round(km * 0.621371, 2)
    return km, miles


class PlacesService:
    def __init__(self):
        # Cache key: (lat_round, lng_round, category, radius, query) -> (data, timestamp)
        self._cache: Dict[Tuple, Tuple[Dict, float]] = {}

    @property
    def is_configured(self) -> bool:
        """Check if Google Maps API key is configured."""
        return settings.is_google_maps_configured

    def _get_api_key(self) -> str:
        return settings.GOOGLE_MAPS_API_KEY.strip()

    async def geocode_query(self, query: str) -> Optional[Dict]:
        """Geocode an address, postal code, or city string into latitude and longitude."""
        if not self.is_configured:
            return None

        clean_query = query.strip()
        if not clean_query:
            return None

        params = {
            "address": clean_query,
            "key": self._get_api_key(),
        }

        try:
            async with httpx.AsyncClient(timeout=settings.PLACES_SEARCH_TIMEOUT_SECONDS) as client:
                resp = await client.get(GOOGLE_GEOCODE_URL, params=params)
                if resp.status_code != 200:
                    logger.warning(f"Google Geocoding API returned status {resp.status_code}")
                    return None

                data = resp.json()
                status = data.get("status")
                if status == "OK" and data.get("results"):
                    first = data["results"][0]
                    location = first.get("geometry", {}).get("location", {})
                    return {
                        "lat": float(location.get("lat")),
                        "lng": float(location.get("lng")),
                        "formatted_address": first.get("formatted_address", clean_query),
                        "place_id": first.get("place_id"),
                    }
                elif status == "ZERO_RESULTS":
                    logger.info(f"No geocoding results found for query: '{clean_query}'")
                    return None
                else:
                    logger.warning(f"Google Geocoding API status: {status} - {data.get('error_message')}")
                    return None
        except Exception as e:
            logger.error(f"Error during Google Geocoding request: {e}")
            return None

    async def _fetch_single_category(
        self,
        client: httpx.AsyncClient,
        lat: float,
        lng: float,
        radius: int,
        category: str,
        query_keyword: Optional[str] = None
    ) -> List[Dict]:
        """Fetch places for a specific category using Google Places Nearby Search."""
        config = CATEGORY_CONFIGS.get(category, CATEGORY_CONFIGS["clinic"])
        keyword = config["keyword"]
        if query_keyword:
            keyword = f"{query_keyword} ({keyword})"

        params = {
            "location": f"{lat},{lng}",
            "radius": str(radius),
            "type": config["type"],
            "keyword": keyword,
            "key": self._get_api_key(),
        }

        try:
            resp = await client.get(GOOGLE_NEARBY_SEARCH_URL, params=params)
            if resp.status_code != 200:
                logger.warning(f"Nearby search failed for {category}: HTTP {resp.status_code}")
                return []

            data = resp.json()
            status = data.get("status")
            if status not in ("OK", "ZERO_RESULTS"):
                logger.warning(f"Google Nearby Search status for {category}: {status} - {data.get('error_message')}")
                return []

            raw_places = data.get("results", [])
            items = []
            for item in raw_places:
                loc = item.get("geometry", {}).get("location", {})
                p_lat = loc.get("lat")
                p_lng = loc.get("lng")
                if p_lat is None or p_lng is None:
                    continue

                km, miles = haversine_distance(lat, lng, float(p_lat), float(p_lng))
                place_id = item.get("place_id", "")
                name = item.get("name", "Medical Facility")
                address = item.get("vicinity") or item.get("formatted_address") or ""

                dest_query = urllib.parse.quote(f"{name} {address}".strip())
                directions_url = f"https://www.google.com/maps/dir/?api=1&destination={dest_query}&destination_place_id={place_id}"
                maps_url = f"https://www.google.com/maps/place/?q=place_id:{place_id}"

                open_now = None
                opening_hours_data = item.get("opening_hours")
                if opening_hours_data and isinstance(opening_hours_data, dict):
                    open_now = opening_hours_data.get("open_now")

                rating = item.get("rating")
                if rating is not None:
                    try:
                        rating = round(float(rating), 1)
                    except (ValueError, TypeError):
                        rating = None

                user_ratings_total = item.get("user_ratings_total")

                items.append({
                    "id": place_id,
                    "place_id": place_id,
                    "name": name,
                    "category": category,
                    "category_label": config["label"],
                    "address": address,
                    "lat": float(p_lat),
                    "lng": float(p_lng),
                    "distance_km": km,
                    "distance_miles": miles,
                    "phone": None,  # Will be enriched or provided via Place Details
                    "rating": rating,
                    "user_ratings_total": user_ratings_total,
                    "is_open_now": open_now,
                    "opening_hours": None,
                    "fees_info": "Contact for fees",
                    "source": "Google Places",
                    "directions_url": directions_url,
                    "maps_url": maps_url,
                    "types": item.get("types", []),
                })

            return items
        except Exception as e:
            logger.error(f"Error searching nearby care for category {category}: {e}")
            return []

    async def search_nearby(
        self,
        lat: float,
        lng: float,
        radius: int = 5000,
        category: str = "all",
        query_keyword: Optional[str] = None
    ) -> Dict:
        """
        Search nearby clinics, doctors, and pharmacies.
        Returns synchronized results, center metadata, and clinical disclaimers.
        """
        if not self.is_configured:
            return {
                "success": False,
                "configured": False,
                "message": (
                    "Google Maps Platform Places API is not configured on the server. "
                    "To enable live clinic, doctor, and pharmacy search, set GOOGLE_MAPS_API_KEY "
                    "in the backend environment."
                ),
                "results": [],
                "total": 0,
                "center": {"lat": lat, "lng": lng},
                "category": category,
                "radius_meters": radius,
            }

        # Check in-memory cache (round coordinates to 3 decimals ~ 110 meters)
        cache_key = (round(lat, 3), round(lng, 3), category, radius, query_keyword or "")
        now = time.time()
        if cache_key in self._cache:
            cached_data, expire_at = self._cache[cache_key]
            if now < expire_at:
                return cached_data

        categories_to_query = (
            ["clinic", "doctor", "pharmacy"]
            if category == "all"
            else [category] if category in CATEGORY_CONFIGS else ["clinic"]
        )

        async with httpx.AsyncClient(timeout=settings.PLACES_SEARCH_TIMEOUT_SECONDS) as client:
            tasks = [
                self._fetch_single_category(client, lat, lng, radius, cat, query_keyword)
                for cat in categories_to_query
            ]
            category_results = await asyncio.gather(*tasks, return_exceptions=True)

        combined_results: List[Dict] = []
        seen_place_ids = set()

        for res in category_results:
            if isinstance(res, list):
                for item in res:
                    pid = item.get("place_id")
                    if pid and pid not in seen_place_ids:
                        seen_place_ids.add(pid)
                        combined_results.append(item)

        # Sort by proximity
        combined_results.sort(key=lambda x: x.get("distance_km", 9999.0))

        response = {
            "success": True,
            "configured": True,
            "results": combined_results,
            "total": len(combined_results),
            "center": {"lat": lat, "lng": lng},
            "category": category,
            "radius_meters": radius,
            "disclaimer": (
                "Listings, hours, and contact details are retrieved via Google Places. "
                "Always verify services, fees, and appointment availability directly with the provider. "
                "BioTrajectory does not provide medical recommendations or endorse specific facilities. "
                "For life-threatening emergencies, immediately dial 911 or your local emergency number."
            ),
        }

        # Save to ephemeral cache
        if len(self._cache) >= MAX_CACHE_SIZE:
            # Purge expired items
            self._cache = {k: v for k, v in self._cache.items() if v[1] > now}

        self._cache[cache_key] = (response, now + CACHE_TTL_SECONDS)
        return response

    async def get_place_details(self, place_id: str) -> Optional[Dict]:
        """Fetch additional place details such as phone number and opening hours."""
        if not self.is_configured or not place_id:
            return None

        params = {
            "place_id": place_id,
            "fields": "name,formatted_address,formatted_phone_number,international_phone_number,opening_hours,website,url,rating,user_ratings_total",
            "key": self._get_api_key(),
        }

        try:
            async with httpx.AsyncClient(timeout=settings.PLACES_SEARCH_TIMEOUT_SECONDS) as client:
                resp = await client.get(GOOGLE_PLACE_DETAILS_URL, params=params)
                if resp.status_code != 200:
                    return None

                data = resp.json()
                if data.get("status") == "OK":
                    res = data.get("result", {})
                    hours = res.get("opening_hours", {})
                    return {
                        "place_id": place_id,
                        "phone": res.get("formatted_phone_number") or res.get("international_phone_number"),
                        "website": res.get("website"),
                        "maps_url": res.get("url"),
                        "weekday_text": hours.get("weekday_text"),
                        "open_now": hours.get("open_now"),
                    }
                return None
        except Exception as e:
            logger.error(f"Error fetching place details for {place_id}: {e}")
            return None


places_service = PlacesService()
